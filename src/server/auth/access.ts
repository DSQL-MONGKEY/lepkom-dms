import { prisma } from '@/lib/db';
import { AppError } from '@/server/errors';
import type { AuthUser } from './session';
import type { WorkspaceRole } from '@/generated/prisma/enums';

export function isAdmin(user: AuthUser) {
  return user.role === 'ADMIN';
}

export function isStaff(user: AuthUser) {
  return user.role === 'STAFF' || user.role === 'ADMIN';
}

export function requireStaff(user: AuthUser) {
  if (!isStaff(user)) {
    throw new AppError(403, 'FORBIDDEN', 'Hanya staff atau admin yang dapat melakukan aksi ini');
  }
}

export function requireAdmin(user: AuthUser) {
  if (!isAdmin(user)) {
    throw new AppError(403, 'FORBIDDEN', 'Hanya admin yang dapat melakukan aksi ini');
  }
}

export type WorkspaceAccess = {
  workspace: NonNullable<Awaited<ReturnType<typeof getWorkspaceWithAccess>>>;
  membership: { role: WorkspaceRole } | null;
  canManage: boolean;
  canView: boolean;
};

async function getWorkspaceWithAccess(workspaceId: string, userId: string) {
  return prisma.revisionWorkspace.findUnique({
    where: { id: workspaceId },
    include: {
      module: true,
      basedOnVersion: true,
      members: { where: { userId } },
      _count: { select: { workItems: true, candidates: true } }
    }
  });
}

export async function getWorkspaceAccess(
  user: AuthUser,
  workspaceId: string
): Promise<WorkspaceAccess> {
  const workspace = await getWorkspaceWithAccess(workspaceId, user.id);
  if (!workspace) throw new AppError(404, 'NOT_FOUND', 'Workspace tidak ditemukan');

  const membership = workspace.members[0] ? { role: workspace.members[0].role } : null;
  const canManage = membership?.role === 'LEAD' || isAdmin(user);
  const canView = isStaff(user) || membership !== null || workspace.status === 'PUBLISHED';

  return { workspace, membership, canManage, canView };
}

export async function requireWorkspaceView(user: AuthUser, workspaceId: string) {
  const access = await getWorkspaceAccess(user, workspaceId);
  if (!access.canView) throw new AppError(403, 'FORBIDDEN', 'Anda bukan anggota workspace ini');
  return access;
}

export async function requireWorkspaceManager(user: AuthUser, workspaceId: string) {
  const access = await requireWorkspaceView(user, workspaceId);
  if (!access.canManage) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Hanya lead workspace atau admin yang dapat mengelola workspace'
    );
  }
  return access;
}

export function canApproveSubmission(
  user: AuthUser,
  membershipRole: WorkspaceRole | null,
  uploaderId: string
) {
  if (uploaderId === user.id) return false;
  if (isAdmin(user)) return true;
  return isStaff(user) && (membershipRole === 'LEAD' || membershipRole === 'REVIEWER');
}
