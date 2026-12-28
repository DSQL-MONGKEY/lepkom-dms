import 'server-only';
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { AppError } from './errors';
import { writeAudit } from './audit';
import { requireStaff } from './auth/access';
import type { AuthUser } from './auth/session';
import { attachableFile } from './files';
import { hashToken } from './auth/tokens';
import type { ShareMode } from '@/generated/prisma/enums';

type ModuleInput = {
  code: string;
  title: string;
  category?: string | null;
  description?: string | null;
};

function normalizeModuleInput(input: ModuleInput) {
  return {
    code: input.code.trim().toUpperCase(),
    title: input.title.trim(),
    category: input.category?.trim() || null,
    description: input.description?.trim() || null
  };
}

async function lockModule(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  moduleId: string
) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Module" WHERE "id" = ${moduleId} FOR UPDATE
  `;
  if (rows.length === 0) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');
}

export async function createModule(actor: AuthUser, input: ModuleInput, request?: Request) {
  requireStaff(actor);
  const data = normalizeModuleInput(input);
  const existing = await prisma.module.findUnique({ where: { code: data.code } });
  if (existing) throw new AppError(409, 'CODE_EXISTS', 'Kode modul sudah digunakan');

  const moduleRecord = await prisma.module.create({
    data: { ...data, createdById: actor.id }
  });
  await writeAudit(
    {
      actorId: actor.id,
      action: 'module.create',
      entityType: 'Module',
      entityId: moduleRecord.id,
      metadata: { code: moduleRecord.code, title: moduleRecord.title },
      request
    },
    prisma
  );
  return moduleRecord;
}

export async function updateModule(
  actor: AuthUser,
  moduleId: string,
  input: Partial<ModuleInput> & { archived?: boolean },
  request?: Request
) {
  requireStaff(actor);
  const moduleRecord = await prisma.module.findUnique({ where: { id: moduleId } });
  if (!moduleRecord) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');

  const data: Record<string, unknown> = {};
  if (input.code !== undefined) data.code = input.code.trim().toUpperCase();
  if (input.title !== undefined) data.title = input.title.trim();
  if (input.category !== undefined) data.category = input.category?.trim() || null;
  if (input.description !== undefined) data.description = input.description?.trim() || null;
  if (input.archived !== undefined) data.archivedAt = input.archived ? new Date() : null;

  if (typeof data.code === 'string' && data.code !== moduleRecord.code) {
    const existing = await prisma.module.findUnique({ where: { code: data.code } });
    if (existing && existing.id !== moduleId) {
      throw new AppError(409, 'CODE_EXISTS', 'Kode modul sudah digunakan');
    }
  }

  const updated = await prisma.module.update({ where: { id: moduleId }, data });
  await writeAudit(
    {
      actorId: actor.id,
      action:
        input.archived !== undefined
          ? input.archived
            ? 'module.archive'
            : 'module.unarchive'
          : 'module.update',
      entityType: 'Module',
      entityId: moduleId,
      metadata: { fields: Object.keys(data) },
      request
    },
    prisma
  );
  return updated;
}

export async function importVersion(
  actor: AuthUser,
  moduleId: string,
  input: {
    year: number;
    changeSummary: string;
    fileId: string;
    makeActive?: boolean;
    parentVersionId?: string | null;
  },
  request?: Request
) {
  requireStaff(actor);
  const moduleRecord = await prisma.module.findUnique({ where: { id: moduleId } });
  if (!moduleRecord) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');
  const parentVersion = input.parentVersionId
    ? await prisma.moduleVersion.findUnique({ where: { id: input.parentVersionId } })
    : null;
  if (input.parentVersionId && (!parentVersion || parentVersion.moduleId !== moduleId)) {
    throw new AppError(404, 'NOT_FOUND', 'Versi induk tidak ditemukan pada modul ini');
  }
  const file = await attachableFile(input.fileId, actor, ['VERSION']);

  const version = await prisma.$transaction(async (tx) => {
    await lockModule(tx, moduleId);
    const active = await tx.moduleVersion.findFirst({ where: { moduleId, isActive: true } });
    const latest = await tx.moduleVersion.aggregate({
      where: { moduleId },
      _max: { versionNo: true }
    });
    const makeActive = input.makeActive !== false || !active;
    if (makeActive) {
      await tx.moduleVersion.updateMany({
        where: { moduleId, isActive: true },
        data: { isActive: false }
      });
    }

    const created = await tx.moduleVersion.create({
      data: {
        moduleId,
        versionNo: (latest._max.versionNo ?? 0) + 1,
        year: input.year,
        title: moduleRecord.title,
        changeSummary: input.changeSummary.trim(),
        source: 'IMPORT',
        isActive: makeActive,
        basedOnVersionId: parentVersion?.id ?? null,
        sourceFileId: file.id,
        publishedById: actor.id
      }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'module.version.import',
        entityType: 'ModuleVersion',
        entityId: created.id,
        metadata: {
          moduleId,
          versionNo: created.versionNo,
          year: created.year,
          makeActive,
          parentVersionId: parentVersion?.id ?? null
        },
        request
      },
      tx
    );
    return created;
  });

  return version;
}

export async function activateVersion(
  actor: AuthUser,
  moduleId: string,
  versionId: string,
  request?: Request
) {
  requireStaff(actor);
  const version = await prisma.moduleVersion.findUnique({ where: { id: versionId } });
  if (!version || version.moduleId !== moduleId) {
    throw new AppError(404, 'NOT_FOUND', 'Versi tidak ditemukan pada modul ini');
  }
  if (version.isActive) return version;
  const moduleRecord = await prisma.module.findUnique({ where: { id: moduleId } });
  if (moduleRecord?.archivedAt) throw new AppError(409, 'MODULE_ARCHIVED', 'Modul diarsipkan');

  const updated = await prisma.$transaction(async (tx) => {
    await lockModule(tx, moduleId);
    await tx.moduleVersion.updateMany({
      where: { moduleId, isActive: true },
      data: { isActive: false }
    });
    const active = await tx.moduleVersion.update({
      where: { id: versionId },
      data: { isActive: true }
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'module.version.activate',
        entityType: 'ModuleVersion',
        entityId: versionId,
        metadata: { moduleId, versionNo: version.versionNo },
        request
      },
      tx
    );
    return active;
  });
  return updated;
}

export async function createShareLink(
  actor: AuthUser,
  moduleId: string,
  input: {
    mode: ShareMode;
    versionId?: string | null;
    allowDownload: boolean;
    expiresAt?: Date | null;
  },
  request?: Request
) {
  requireStaff(actor);
  const moduleRecord = await prisma.module.findUnique({ where: { id: moduleId } });
  if (!moduleRecord) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');
  if (moduleRecord.archivedAt) throw new AppError(409, 'MODULE_ARCHIVED', 'Modul diarsipkan');
  if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) {
    throw new AppError(422, 'INVALID_EXPIRY', 'Masa berlaku harus di masa depan');
  }

  let versionId: string | null = null;
  if (input.mode === 'PINNED') {
    if (!input.versionId)
      throw new AppError(422, 'VERSION_REQUIRED', 'Versi wajib dipilih untuk link terpin');
    const version = await prisma.moduleVersion.findUnique({ where: { id: input.versionId } });
    if (!version || version.moduleId !== moduleId) {
      throw new AppError(404, 'NOT_FOUND', 'Versi tidak ditemukan pada modul ini');
    }
    versionId = version.id;
  }

  const token = randomBytes(32).toString('base64url');
  const link = await prisma.shareLink.create({
    data: {
      tokenHash: hashToken(token),
      mode: input.mode,
      moduleId,
      versionId,
      allowDownload: input.allowDownload,
      expiresAt: input.expiresAt ?? null,
      createdById: actor.id
    }
  });

  await writeAudit(
    {
      actorId: actor.id,
      action: 'share.create',
      entityType: 'ShareLink',
      entityId: link.id,
      metadata: { moduleId, mode: input.mode, versionId, allowDownload: input.allowDownload },
      request
    },
    prisma
  );

  return { id: link.id, url: `${getEnv().APP_URL.replace(/\/$/, '')}/s/${token}` };
}

export async function revokeShareLink(actor: AuthUser, shareId: string, request?: Request) {
  requireStaff(actor);
  const link = await prisma.shareLink.findUnique({ where: { id: shareId } });
  if (!link) throw new AppError(404, 'NOT_FOUND', 'Link tidak ditemukan');
  if (link.revokedAt) return link;
  const updated = await prisma.shareLink.update({
    where: { id: shareId },
    data: { revokedAt: new Date() }
  });
  await writeAudit(
    {
      actorId: actor.id,
      action: 'share.revoke',
      entityType: 'ShareLink',
      entityId: shareId,
      metadata: { moduleId: link.moduleId },
      request
    },
    prisma
  );
  return updated;
}

const versionInclude = {
  sourceFile: { include: { preview: true } }
} as const;

export async function resolvePublicShare(token: string) {
  const link = await prisma.shareLink.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      module: true,
      version: { include: versionInclude }
    }
  });
  if (!link || link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) return null;
  if (link.module.archivedAt) return null;

  let version = link.version;
  if (link.mode === 'LATEST') {
    version = await prisma.moduleVersion.findFirst({
      where: { moduleId: link.moduleId, isActive: true },
      include: versionInclude
    });
  }
  if (!version) return null;

  void prisma.shareLink
    .update({
      where: { id: link.id },
      data: { lastAccessedAt: new Date(), accessCount: { increment: 1 } }
    })
    .catch(() => undefined);

  return {
    link: {
      id: link.id,
      mode: link.mode,
      allowDownload: link.allowDownload,
      expiresAt: link.expiresAt
    },
    module: {
      code: link.module.code,
      title: link.module.title,
      category: link.module.category,
      description: link.module.description
    },
    version: {
      id: version.id,
      versionNo: version.versionNo,
      year: version.year,
      title: version.title,
      changeSummary: version.changeSummary,
      publishedAt: version.publishedAt,
      isActive: version.isActive,
      sourceFile: version.sourceFile
    }
  };
}

export async function assertModuleExists(moduleId: string) {
  const moduleRecord = await prisma.module.findUnique({ where: { id: moduleId } });
  if (!moduleRecord) throw new AppError(404, 'NOT_FOUND', 'Modul tidak ditemukan');
  return moduleRecord;
}
