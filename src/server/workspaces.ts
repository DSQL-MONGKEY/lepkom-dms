import 'server-only';
import { prisma } from '@/lib/db';
import { AppError } from './errors';
import { writeAudit } from './audit';
import {
  canApproveSubmission,
  isAdmin,
  requireStaff,
  requireWorkspaceManager
} from './auth/access';
import type { AuthUser } from './auth/session';
import { attachableFile } from './files';
import type { WorkItemKind, WorkspaceRole } from '@/generated/prisma/enums';

async function lockRow(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  table: 'RevisionWorkspace' | 'WorkItem' | 'Submission',
  id: string
) {
  const identifier = `"${table}"`;
  const rows =
    table === 'RevisionWorkspace'
      ? await tx.$queryRaw<
          Array<{ id: string }>
        >`SELECT "id" FROM "RevisionWorkspace" WHERE "id" = ${id} FOR UPDATE`
      : table === 'WorkItem'
        ? await tx.$queryRaw<
            Array<{ id: string }>
          >`SELECT "id" FROM "WorkItem" WHERE "id" = ${id} FOR UPDATE`
        : await tx.$queryRaw<
            Array<{ id: string }>
          >`SELECT "id" FROM "Submission" WHERE "id" = ${id} FOR UPDATE`;
  if (rows.length === 0) throw new AppError(404, 'NOT_FOUND', `Data ${identifier} tidak ditemukan`);
}

export async function createWorkspace(
  actor: AuthUser,
  moduleId: string,
  input: { title: string; scope: string; targetYear: number; dueDate?: Date | null },
  request?: Request
) {
  requireStaff(actor);
  const moduleRecord = await prisma.module.findUnique({
    where: { id: moduleId },
    include: { versions: { where: { isActive: true }, take: 1 } }
  });
  if (!moduleRecord) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');
  if (moduleRecord.archivedAt) throw new AppError(409, 'MODULE_ARCHIVED', 'Modul diarsipkan');
  const active = moduleRecord.versions[0];
  if (!active)
    throw new AppError(
      409,
      'NO_ACTIVE_VERSION',
      'Modul belum memiliki versi aktif. Impor versi awal terlebih dahulu.'
    );

  try {
    const workspace = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Module" WHERE "id" = ${moduleId} FOR UPDATE`;
      const existing = await tx.revisionWorkspace.findFirst({
        where: { moduleId, status: 'OPEN' }
      });
      if (existing)
        throw new AppError(
          409,
          'OPEN_WORKSPACE_EXISTS',
          'Modul ini masih memiliki workspace revisi terbuka'
        );

      const lastSequence = await tx.revisionWorkspace.aggregate({
        where: { moduleId },
        _max: { sequenceNo: true }
      });
      const sequenceNo = (lastSequence._max.sequenceNo ?? 0) + 1;

      const created = await tx.revisionWorkspace.create({
        data: {
          moduleId,
          sequenceNo,
          basedOnVersionId: active.id,
          title: input.title.trim(),
          scope: input.scope.trim(),
          targetYear: input.targetYear,
          dueDate: input.dueDate ?? null,
          createdById: actor.id,
          members: {
            create: { userId: actor.id, role: 'LEAD', addedById: actor.id }
          }
        }
      });
      await writeAudit(
        {
          actorId: actor.id,
          action: 'workspace.create',
          entityType: 'RevisionWorkspace',
          entityId: created.id,
          metadata: {
            moduleId,
            sequenceNo,
            basedOnVersionId: active.id,
            targetYear: input.targetYear
          },
          request
        },
        tx
      );
      return created;
    });
    return workspace;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
      throw new AppError(
        409,
        'OPEN_WORKSPACE_EXISTS',
        'Modul ini masih memiliki workspace revisi terbuka'
      );
    }
    throw error;
  }
}

export async function cancelWorkspace(actor: AuthUser, workspaceId: string, request?: Request) {
  await requireWorkspaceManager(actor, workspaceId);
  const workspace = await prisma.revisionWorkspace.findUnique({ where: { id: workspaceId } });
  if (!workspace) throw new AppError(404, 'NOT_FOUND', 'Workspace tidak ditemukan');
  if (workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');

  await prisma.$transaction(async (tx) => {
    await lockRow(tx, 'RevisionWorkspace', workspaceId);
    await tx.releaseCandidate.updateMany({
      where: { workspaceId, status: 'READY' },
      data: { status: 'SUPERSEDED' }
    });
    await tx.revisionWorkspace.update({
      where: { id: workspaceId },
      data: { status: 'CANCELLED', closedAt: new Date() }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'workspace.cancel',
        entityType: 'RevisionWorkspace',
        entityId: workspaceId,
        request
      },
      tx
    );
  });
}

export async function addWorkspaceMember(
  actor: AuthUser,
  workspaceId: string,
  input: { userId: string; role: WorkspaceRole },
  request?: Request
) {
  const access = await requireWorkspaceManager(actor, workspaceId);
  if (access.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  const target = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!target || target.status !== 'ACTIVE')
    throw new AppError(404, 'NOT_FOUND', 'User aktif tidak ditemukan');
  if ((input.role === 'LEAD' || input.role === 'REVIEWER') && target.role === 'ASSISTANT') {
    throw new AppError(
      422,
      'ROLE_NOT_ALLOWED',
      'Lead dan reviewer harus memiliki role global staff atau admin'
    );
  }

  const existingMember = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: input.userId } }
  });
  if (existingMember?.role === 'LEAD' && input.role !== 'LEAD') {
    const leads = await prisma.workspaceMember.count({ where: { workspaceId, role: 'LEAD' } });
    if (leads <= 1)
      throw new AppError(409, 'LAST_LEAD', 'Workspace harus memiliki minimal satu lead');
  }

  const member = await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId, userId: input.userId } },
    create: { workspaceId, userId: input.userId, role: input.role, addedById: actor.id },
    update: { role: input.role }
  });
  await writeAudit(
    {
      actorId: actor.id,
      action: 'workspace.member.set',
      entityType: 'RevisionWorkspace',
      entityId: workspaceId,
      metadata: { userId: input.userId, role: input.role },
      request
    },
    prisma
  );
  return member;
}

export async function removeWorkspaceMember(
  actor: AuthUser,
  workspaceId: string,
  memberId: string,
  request?: Request
) {
  const access = await requireWorkspaceManager(actor, workspaceId);
  if (access.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  const member = await prisma.workspaceMember.findUnique({ where: { id: memberId } });
  if (!member || member.workspaceId !== workspaceId)
    throw new AppError(404, 'NOT_FOUND', 'Anggota tidak ditemukan');

  if (member.role === 'LEAD') {
    const leads = await prisma.workspaceMember.count({ where: { workspaceId, role: 'LEAD' } });
    if (leads <= 1)
      throw new AppError(409, 'LAST_LEAD', 'Workspace harus memiliki minimal satu lead');
  }
  const activeAssignments = await prisma.workItem.count({
    where: {
      workspaceId,
      assigneeId: member.userId,
      status: { notIn: ['APPROVED', 'CANCELLED'] }
    }
  });
  if (activeAssignments > 0) {
    throw new AppError(
      409,
      'HAS_ACTIVE_ASSIGNMENTS',
      'Pindahkan tugas aktif anggota ini sebelum mengeluarkannya'
    );
  }

  await prisma.workspaceMember.delete({ where: { id: memberId } });
  await writeAudit(
    {
      actorId: actor.id,
      action: 'workspace.member.remove',
      entityType: 'RevisionWorkspace',
      entityId: workspaceId,
      metadata: { userId: member.userId },
      request
    },
    prisma
  );
}

async function ensureWorkspaceMember(workspaceId: string, userId: string | null | undefined) {
  if (!userId) return;
  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } }
  });
  if (!member) throw new AppError(422, 'NOT_A_MEMBER', 'Assignee harus anggota workspace');
}

export async function createWorkItem(
  actor: AuthUser,
  workspaceId: string,
  input: {
    title: string;
    description?: string | null;
    kind: WorkItemKind;
    assigneeId?: string | null;
    required: boolean;
    dueDate?: Date | null;
    sortOrder?: number;
  },
  request?: Request
) {
  const access = await requireWorkspaceManager(actor, workspaceId);
  if (access.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  await ensureWorkspaceMember(workspaceId, input.assigneeId);

  const last = await prisma.workItem.aggregate({
    where: { workspaceId },
    _max: { sortOrder: true }
  });
  const item = await prisma.workItem.create({
    data: {
      workspaceId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      kind: input.kind,
      assigneeId: input.assigneeId || null,
      required: input.required,
      dueDate: input.dueDate ?? null,
      sortOrder: input.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
      createdById: actor.id
    }
  });
  await writeAudit(
    {
      actorId: actor.id,
      action: 'work_item.create',
      entityType: 'WorkItem',
      entityId: item.id,
      metadata: { workspaceId, assigneeId: item.assigneeId, kind: item.kind },
      request
    },
    prisma
  );
  return item;
}

export async function updateWorkItem(
  actor: AuthUser,
  workspaceId: string,
  itemId: string,
  input: {
    title?: string;
    description?: string | null;
    kind?: WorkItemKind;
    assigneeId?: string | null;
    required?: boolean;
    dueDate?: Date | null;
    sortOrder?: number;
    action?: 'REOPEN' | 'CANCEL';
  },
  request?: Request
) {
  const access = await requireWorkspaceManager(actor, workspaceId);
  if (access.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  const item = await prisma.workItem.findUnique({ where: { id: itemId } });
  if (!item || item.workspaceId !== workspaceId)
    throw new AppError(404, 'NOT_FOUND', 'Work item tidak ditemukan');

  if (input.action === 'REOPEN') {
    if (item.status !== 'APPROVED')
      throw new AppError(
        409,
        'INVALID_STATE',
        'Hanya item yang sudah disetujui yang dapat dibuka kembali'
      );
    await prisma.$transaction(async (tx) => {
      await lockRow(tx, 'RevisionWorkspace', workspaceId);
      await lockRow(tx, 'WorkItem', itemId);
      await tx.submission.updateMany({
        where: { workItemId: itemId, status: 'APPROVED' },
        data: { status: 'SUPERSEDED' }
      });
      await tx.releaseCandidate.updateMany({
        where: { workspaceId, status: 'READY' },
        data: { status: 'SUPERSEDED' }
      });
      await tx.workItem.update({
        where: { id: itemId },
        data: { status: 'IN_PROGRESS', completedAt: null }
      });
      await writeAudit(
        {
          actorId: actor.id,
          action: 'work_item.reopen',
          entityType: 'WorkItem',
          entityId: itemId,
          metadata: { workspaceId },
          request
        },
        tx
      );
    });
    return;
  }

  if (input.action === 'CANCEL') {
    if (item.status === 'APPROVED')
      throw new AppError(
        409,
        'INVALID_STATE',
        'Item yang sudah disetujui tidak dapat dibatalkan; gunakan buka kembali'
      );
    await prisma.workItem.update({
      where: { id: itemId },
      data: { status: 'CANCELLED', completedAt: new Date() }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'work_item.cancel',
        entityType: 'WorkItem',
        entityId: itemId,
        metadata: { workspaceId },
        request
      },
      prisma
    );
    return;
  }

  if (input.assigneeId !== undefined) {
    await ensureWorkspaceMember(workspaceId, input.assigneeId);
    if (item.status === 'SUBMITTED' || item.status === 'APPROVED') {
      throw new AppError(
        409,
        'INVALID_STATE',
        'Assignee tidak dapat diubah saat item menunggu review atau sudah disetujui'
      );
    }
  }

  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title.trim();
  if (input.description !== undefined) data.description = input.description?.trim() || null;
  if (input.kind !== undefined) data.kind = input.kind;
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId || null;
  if (input.required !== undefined) data.required = input.required;
  if (input.dueDate !== undefined) data.dueDate = input.dueDate;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

  if (Object.keys(data).length > 0) {
    await prisma.workItem.update({ where: { id: itemId }, data });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'work_item.update',
        entityType: 'WorkItem',
        entityId: itemId,
        metadata: { workspaceId, fields: Object.keys(data) },
        request
      },
      prisma
    );
  }
}

export async function createSubmission(
  actor: AuthUser,
  workspaceId: string,
  itemId: string,
  input: { fileId: string; note?: string | null },
  request?: Request
) {
  const item = await prisma.workItem.findUnique({
    where: { id: itemId },
    include: { workspace: true, submissions: { orderBy: { versionNo: 'desc' }, take: 1 } }
  });
  if (!item || item.workspaceId !== workspaceId)
    throw new AppError(404, 'NOT_FOUND', 'Work item tidak ditemukan');
  if (item.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  if (item.status === 'CANCELLED') throw new AppError(409, 'ITEM_CANCELLED', 'Item ini dibatalkan');
  if (item.status === 'APPROVED')
    throw new AppError(
      409,
      'ITEM_APPROVED',
      'Item sudah disetujui; buka kembali terlebih dahulu bila perlu revisi'
    );
  if (!item.assigneeId)
    throw new AppError(409, 'UNASSIGNED', 'Tugaskan item ini kepada anggota sebelum upload');
  if (item.assigneeId !== actor.id)
    throw new AppError(
      403,
      'NOT_ASSIGNEE',
      'Hanya assignee item ini yang dapat mengunggah submission'
    );
  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: actor.id } }
  });
  if (!member || member.role === 'VIEWER') {
    throw new AppError(403, 'FORBIDDEN', 'Anda bukan anggota aktif workspace ini');
  }
  if (item.submissions[0]?.status === 'SUBMITTED') {
    throw new AppError(409, 'AWAITING_REVIEW', 'Submission sebelumnya masih menunggu review');
  }

  const file = await attachableFile(input.fileId, actor, ['SUBMISSION']);

  const submission = await prisma.$transaction(async (tx) => {
    await lockRow(tx, 'RevisionWorkspace', workspaceId);
    const lockedWorkspace = await tx.revisionWorkspace.findUnique({ where: { id: workspaceId } });
    if (!lockedWorkspace || lockedWorkspace.status !== 'OPEN') {
      throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
    }
    await lockRow(tx, 'WorkItem', itemId);
    const lockedItem = await tx.workItem.findUnique({ where: { id: itemId } });
    if (!lockedItem || lockedItem.workspaceId !== workspaceId) {
      throw new AppError(404, 'NOT_FOUND', 'Work item tidak ditemukan');
    }
    if (lockedItem.status === 'CANCELLED')
      throw new AppError(409, 'ITEM_CANCELLED', 'Item ini dibatalkan');
    if (lockedItem.status === 'APPROVED') {
      throw new AppError(
        409,
        'ITEM_APPROVED',
        'Item sudah disetujui; buka kembali terlebih dahulu bila perlu revisi'
      );
    }
    if (lockedItem.assigneeId !== actor.id) {
      throw new AppError(
        403,
        'NOT_ASSIGNEE',
        'Hanya assignee item ini yang dapat mengunggah submission'
      );
    }
    const latest = await tx.submission.findFirst({
      where: { workItemId: itemId },
      orderBy: { versionNo: 'desc' }
    });
    if (latest?.status === 'SUBMITTED')
      throw new AppError(409, 'AWAITING_REVIEW', 'Submission sebelumnya masih menunggu review');

    const created = await tx.submission.create({
      data: {
        workItemId: itemId,
        uploadedById: actor.id,
        versionNo: (latest?.versionNo ?? 0) + 1,
        note: input.note?.trim() || null,
        status: 'SUBMITTED',
        sourceFileId: file.id
      }
    });
    await tx.workItem.update({
      where: { id: itemId },
      data: { status: 'SUBMITTED', completedAt: null }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'submission.create',
        entityType: 'Submission',
        entityId: created.id,
        metadata: { workspaceId, workItemId: itemId, versionNo: created.versionNo },
        request
      },
      tx
    );
    return created;
  });
  return submission;
}

export async function reviewSubmission(
  actor: AuthUser,
  submissionId: string,
  input: { decision: 'APPROVED' | 'CHANGES_REQUESTED'; note?: string | null },
  request?: Request
) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { workItem: { include: { workspace: true } } }
  });
  if (!submission) throw new AppError(404, 'NOT_FOUND', 'Submission tidak ditemukan');
  const workspace = submission.workItem.workspace;
  if (workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
  if (submission.status !== 'SUBMITTED')
    throw new AppError(409, 'ALREADY_REVIEWED', 'Submission ini sudah direview');

  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: workspace.id, userId: actor.id } }
  });
  if (submission.uploadedById === actor.id) {
    throw new AppError(
      403,
      'SELF_APPROVAL',
      'Pengunggah tidak dapat menyetujui submission sendiri'
    );
  }
  if (!canApproveSubmission(actor, membership?.role ?? null, submission.uploadedById)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Hanya reviewer/lead staff yang ditugaskan atau admin yang dapat menyetujui'
    );
  }
  const adminOverride =
    isAdmin(actor) && !(membership?.role === 'LEAD' || membership?.role === 'REVIEWER');
  if (input.decision === 'CHANGES_REQUESTED' && !input.note?.trim()) {
    throw new AppError(422, 'NOTE_REQUIRED', 'Catatan wajib diisi bila meminta revisi');
  }

  await prisma.$transaction(async (tx) => {
    await lockRow(tx, 'RevisionWorkspace', workspace.id);
    const lockedWorkspace = await tx.revisionWorkspace.findUnique({ where: { id: workspace.id } });
    if (!lockedWorkspace || lockedWorkspace.status !== 'OPEN') {
      throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
    }
    await lockRow(tx, 'Submission', submissionId);
    const current = await tx.submission.findUnique({ where: { id: submissionId } });
    if (!current || current.status !== 'SUBMITTED') {
      throw new AppError(409, 'ALREADY_REVIEWED', 'Submission ini sudah direview');
    }

    await tx.review.create({
      data: {
        submissionId,
        reviewerId: actor.id,
        decision: input.decision,
        note: input.note?.trim() || null
      }
    });
    await tx.submission.update({
      where: { id: submissionId },
      data: { status: input.decision, reviewedAt: new Date() }
    });
    await tx.workItem.update({
      where: { id: submission.workItemId },
      data:
        input.decision === 'APPROVED'
          ? { status: 'APPROVED', completedAt: new Date() }
          : { status: 'CHANGES_REQUESTED', completedAt: null }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'submission.review',
        entityType: 'Submission',
        entityId: submissionId,
        metadata: {
          decision: input.decision,
          workspaceId: workspace.id,
          workItemId: submission.workItemId,
          adminOverride
        },
        request
      },
      tx
    );
  });
}

export async function createReleaseCandidate(
  actor: AuthUser,
  workspaceId: string,
  input: { fileId: string; note: string },
  request?: Request
) {
  const access = await requireWorkspaceManager(actor, workspaceId);
  if (access.workspace.status !== 'OPEN')
    throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');

  const requiredItems = await prisma.workItem.findMany({
    where: { workspaceId, required: true },
    select: { title: true, status: true }
  });
  if (requiredItems.length === 0) {
    throw new AppError(
      409,
      'NO_REQUIRED_ITEMS',
      'Tambahkan minimal satu item wajib sebelum membuat kandidat rilis'
    );
  }
  const pendingRequired = requiredItems.filter((item) => item.status !== 'APPROVED');
  if (pendingRequired.length > 0) {
    throw new AppError(
      409,
      'ITEMS_PENDING',
      `Semua item wajib harus disetujui terlebih dahulu. Belum selesai: ${pendingRequired.map((item) => item.title).join(', ')}`
    );
  }

  const file = await attachableFile(input.fileId, actor, ['RELEASE_CANDIDATE']);
  const candidate = await prisma.$transaction(async (tx) => {
    await lockRow(tx, 'RevisionWorkspace', workspaceId);
    const lockedWorkspace = await tx.revisionWorkspace.findUnique({ where: { id: workspaceId } });
    if (!lockedWorkspace || lockedWorkspace.status !== 'OPEN') {
      throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
    }
    const stillPending = await tx.workItem.findMany({
      where: { workspaceId, required: true, status: { not: 'APPROVED' } },
      select: { title: true }
    });
    const requiredCount = await tx.workItem.count({ where: { workspaceId, required: true } });
    if (requiredCount === 0) {
      throw new AppError(
        409,
        'NO_REQUIRED_ITEMS',
        'Tambahkan minimal satu item wajib sebelum membuat kandidat rilis'
      );
    }
    if (stillPending.length > 0) {
      throw new AppError(
        409,
        'ITEMS_PENDING',
        `Semua item wajib harus disetujui terlebih dahulu. Belum selesai: ${stillPending.map((item) => item.title).join(', ')}`
      );
    }
    await tx.releaseCandidate.updateMany({
      where: { workspaceId, status: 'READY' },
      data: { status: 'SUPERSEDED' }
    });
    const created = await tx.releaseCandidate.create({
      data: {
        workspaceId,
        createdById: actor.id,
        sourceFileId: file.id,
        note: input.note.trim(),
        status: 'READY'
      }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'release_candidate.create',
        entityType: 'ReleaseCandidate',
        entityId: created.id,
        metadata: { workspaceId },
        request
      },
      tx
    );
    return created;
  });
  return candidate;
}

export async function publishWorkspace(actor: AuthUser, workspaceId: string, request?: Request) {
  await requireWorkspaceManager(actor, workspaceId);

  const version = await prisma.$transaction(async (tx) => {
    await lockRow(tx, 'RevisionWorkspace', workspaceId);
    const workspace = await tx.revisionWorkspace.findUnique({
      where: { id: workspaceId },
      include: { module: true }
    });
    if (!workspace) throw new AppError(404, 'NOT_FOUND', 'Workspace tidak ditemukan');
    if (workspace.status !== 'OPEN')
      throw new AppError(409, 'WORKSPACE_CLOSED', 'Workspace sudah ditutup');
    if (workspace.module.archivedAt) throw new AppError(409, 'MODULE_ARCHIVED', 'Modul diarsipkan');

    await tx.$queryRaw`SELECT "id" FROM "Module" WHERE "id" = ${workspace.moduleId} FOR UPDATE`;
    const active = await tx.moduleVersion.findFirst({
      where: { moduleId: workspace.moduleId, isActive: true }
    });
    if (!active || active.id !== workspace.basedOnVersionId) {
      throw new AppError(
        409,
        'BASE_VERSION_CHANGED',
        'Versi aktif modul sudah berubah. Batalkan workspace dan buat revisi baru dari versi aktif.'
      );
    }

    const pendingRequired = await tx.workItem.findMany({
      where: { workspaceId, required: true, status: { not: 'APPROVED' } },
      select: { title: true }
    });
    if (pendingRequired.length > 0) {
      throw new AppError(
        409,
        'ITEMS_PENDING',
        `Semua item wajib harus disetujui sebelum publish. Belum selesai: ${pendingRequired.map((item) => item.title).join(', ')}`
      );
    }

    const candidate = await tx.releaseCandidate.findFirst({
      where: { workspaceId, status: 'READY' },
      orderBy: { createdAt: 'desc' }
    });
    if (!candidate)
      throw new AppError(409, 'NO_CANDIDATE', 'Unggah file final terlebih dahulu sebelum publish');

    const latest = await tx.moduleVersion.aggregate({
      where: { moduleId: workspace.moduleId },
      _max: { versionNo: true }
    });
    await tx.moduleVersion.updateMany({
      where: { moduleId: workspace.moduleId, isActive: true },
      data: { isActive: false }
    });
    const created = await tx.moduleVersion.create({
      data: {
        moduleId: workspace.moduleId,
        versionNo: (latest._max.versionNo ?? 0) + 1,
        year: workspace.targetYear,
        title: workspace.module.title,
        changeSummary: candidate.note,
        source: 'WORKSPACE',
        isActive: true,
        basedOnVersionId: workspace.basedOnVersionId,
        originWorkspaceId: workspaceId,
        sourceFileId: candidate.sourceFileId,
        publishedById: actor.id
      }
    });
    await tx.releaseCandidate.update({
      where: { id: candidate.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() }
    });
    await tx.revisionWorkspace.update({
      where: { id: workspaceId },
      data: { status: 'PUBLISHED', closedAt: new Date() }
    });
    await tx.module.update({
      where: { id: workspace.moduleId },
      data: { updatedAt: new Date() }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'workspace.publish',
        entityType: 'ModuleVersion',
        entityId: created.id,
        metadata: {
          workspaceId,
          moduleId: workspace.moduleId,
          versionNo: created.versionNo,
          sourceFileId: candidate.sourceFileId
        },
        request
      },
      tx
    );
    return created;
  });

  return version;
}
