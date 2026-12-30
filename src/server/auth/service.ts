import 'server-only';
import { prisma } from '@/lib/db';
import { getEnv, isDevLoginEnabled } from '@/lib/env';
import { AppError } from '@/server/errors';
import { writeAudit } from '@/server/audit';
import { sendInviteEmail, sendPasswordResetEmail } from '@/server/email';
import type { GlobalRole, UserStatus } from '@/generated/prisma/enums';
import { hashPassword, verifyPassword } from './password';
import { generateOpaqueToken, hashToken, signAccessToken } from './tokens';
import {
  createSession,
  resolveRefreshSession,
  revokeAllUserSessions,
  sessionUser
} from './session';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

function publicUser(user: {
  id: string;
  email: string;
  name: string;
  role: GlobalRole;
  status: UserStatus;
  createdAt: Date;
  lastLoginAt: Date | null;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  };
}

async function issueSession(
  user: { id: string; role: GlobalRole },
  meta: { ip?: string | null; userAgent?: string | null }
) {
  const { token: refreshToken, session, expiresAt } = await createSession(user.id, meta);
  const accessToken = await signAccessToken({
    userId: user.id,
    sessionId: session.id,
    role: user.role
  });
  return { accessToken, refreshToken, refreshExpiresAt: expiresAt };
}

export async function login(
  email: string,
  password: string,
  meta: { ip?: string | null; userAgent?: string | null }
) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.passwordHash) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw new AppError(
      429,
      'ACCOUNT_LOCKED',
      'Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.'
    );
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'Akun belum aktif atau sedang dinonaktifkan');
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: attempts >= MAX_FAILED_LOGINS ? 0 : attempts,
        lockedUntil:
          attempts >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null
      }
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() }
  });

  return {
    user: publicUser(updated),
    ...(await issueSession(updated, meta))
  };
}

/**
 * Login cepat khusus development: pilih user aktif tanpa password.
 * Mengembalikan 404 saat fitur tidak aktif agar tidak membocorkan keberadaannya di production.
 */
export async function devLogin(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null },
  request?: Request
) {
  if (!isDevLoginEnabled()) {
    throw new AppError(404, 'NOT_FOUND', 'Fitur tidak tersedia');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(404, 'NOT_FOUND', 'User aktif tidak ditemukan');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null }
  });

  await writeAudit(
    {
      actorId: updated.id,
      action: 'auth.dev_login',
      entityType: 'User',
      entityId: updated.id,
      request
    },
    prisma
  );

  return {
    user: publicUser(updated),
    ...(await issueSession(updated, meta))
  };
}

export async function refreshAccessToken(refreshToken: string | undefined) {
  const session = await resolveRefreshSession(refreshToken, { touch: true });
  if (!session) throw new AppError(401, 'INVALID_SESSION', 'Sesi telah berakhir');
  const user = sessionUser(session);
  const accessToken = await signAccessToken({
    userId: user.id,
    sessionId: session.id,
    role: user.role
  });
  return { accessToken, user };
}

export async function createInvite(
  adminId: string,
  input: { name: string; email: string; role: GlobalRole },
  request?: Request
) {
  const env = getEnv();
  const email = input.email.trim().toLowerCase();
  const token = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + env.INVITE_TTL_HOURS * 60 * 60 * 1000);

  const { user, invite } = await prisma.$transaction(async (tx) => {
    let user = await tx.user.findUnique({ where: { email } });
    if (user && user.status !== 'INVITED') {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email ini sudah terdaftar');
    }

    if (user) {
      user = await tx.user.update({
        where: { id: user.id },
        data: { name: input.name, role: input.role }
      });
      await tx.inviteToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() }
      });
    } else {
      user = await tx.user.create({
        data: { name: input.name, email, role: input.role, status: 'INVITED' }
      });
    }

    const invite = await tx.inviteToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt, createdById: adminId }
    });

    await writeAudit(
      {
        actorId: adminId,
        action: 'user.invite',
        entityType: 'User',
        entityId: user.id,
        metadata: { email, role: input.role },
        request
      },
      tx
    );

    return { user, invite };
  });

  const inviteUrl = `${env.APP_URL.replace(/\/$/, '')}/invite/${token}`;
  let emailSent = false;
  try {
    emailSent = await sendInviteEmail(user.email, user.name, inviteUrl);
  } catch (error) {
    console.error('[invite] gagal mengirim email undangan', error);
  }

  return { user: publicUser(user), inviteId: invite.id, inviteUrl, emailSent };
}

export async function getInviteByToken(token: string) {
  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  });
  if (
    !invite ||
    invite.usedAt ||
    invite.expiresAt.getTime() <= Date.now() ||
    invite.user.status !== 'INVITED'
  ) {
    return null;
  }
  return { name: invite.user.name, email: invite.user.email };
}

export async function acceptInvite(token: string, password: string, request?: Request) {
  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  });
  if (
    !invite ||
    invite.usedAt ||
    invite.expiresAt.getTime() <= Date.now() ||
    invite.user.status !== 'INVITED'
  ) {
    throw new AppError(410, 'INVITE_EXPIRED', 'Tautan undangan tidak valid atau sudah kedaluwarsa');
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: invite.userId },
      data: { passwordHash, status: 'ACTIVE' }
    });
    await tx.inviteToken.update({
      where: { id: invite.id },
      data: { usedAt: new Date() }
    });
    await tx.inviteToken.updateMany({
      where: { userId: invite.userId, id: { not: invite.id }, usedAt: null },
      data: { usedAt: new Date() }
    });
    await writeAudit(
      {
        actorId: invite.userId,
        action: 'user.accept_invite',
        entityType: 'User',
        entityId: invite.userId,
        request
      },
      tx
    );
  });
}

async function createResetTokenForUser(userId: string) {
  const env = getEnv();
  const token = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + env.RESET_TTL_MINUTES * 60 * 1000);
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() }
    });
    await tx.passwordResetToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt }
    });
  });
  return { token, expiresAt, url: `${env.APP_URL.replace(/\/$/, '')}/reset-password/${token}` };
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || user.status !== 'ACTIVE') return;

  const reset = await createResetTokenForUser(user.id);
  try {
    await sendPasswordResetEmail(user.email, user.name, reset.url);
  } catch (error) {
    console.error('[password-reset] gagal mengirim email', error);
  }
}

export async function adminCreateResetLink(adminId: string, userId: string, request?: Request) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(404, 'NOT_FOUND', 'User aktif tidak ditemukan');
  }
  const reset = await createResetTokenForUser(user.id);
  let emailSent = false;
  try {
    emailSent = await sendPasswordResetEmail(user.email, user.name, reset.url);
  } catch (error) {
    console.error('[password-reset] gagal mengirim email', error);
  }
  await writeAudit(
    {
      actorId: adminId,
      action: 'user.reset_link',
      entityType: 'User',
      entityId: user.id,
      request
    },
    prisma
  );
  return { resetUrl: reset.url, emailSent };
}

export async function getResetTokenInfo(token: string) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  });
  if (
    !record ||
    record.usedAt ||
    record.expiresAt.getTime() <= Date.now() ||
    record.user.status !== 'ACTIVE'
  ) {
    return null;
  }
  return { name: record.user.name, email: record.user.email };
}

export async function resetPassword(token: string, password: string, request?: Request) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) }
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(410, 'RESET_EXPIRED', 'Tautan reset tidak valid atau sudah kedaluwarsa');
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null }
    });
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() }
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, id: { not: record.id }, usedAt: null },
      data: { usedAt: new Date() }
    });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await writeAudit(
      {
        actorId: record.userId,
        action: 'user.reset_password',
        entityType: 'User',
        entityId: record.userId,
        request
      },
      tx
    );
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  request?: Request
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) throw new AppError(404, 'NOT_FOUND', 'User tidak ditemukan');
  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) throw new AppError(400, 'INVALID_PASSWORD', 'Password saat ini salah');

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await writeAudit(
      {
        actorId: userId,
        action: 'user.change_password',
        entityType: 'User',
        entityId: userId,
        request
      },
      tx
    );
  });
}

export async function updateUser(
  adminId: string,
  userId: string,
  input: { role?: GlobalRole; status?: 'ACTIVE' | 'SUSPENDED' },
  request?: Request
) {
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new AppError(404, 'NOT_FOUND', 'User tidak ditemukan');
  if (target.status === 'INVITED') {
    throw new AppError(409, 'USER_INVITED', 'User belum menerima undangan');
  }

  const removingAdmin =
    target.role === 'ADMIN' &&
    target.status === 'ACTIVE' &&
    ((input.role && input.role !== 'ADMIN') || input.status === 'SUSPENDED');
  if (removingAdmin) {
    const otherAdmins = await prisma.user.count({
      where: { role: 'ADMIN', status: 'ACTIVE', id: { not: target.id } }
    });
    if (otherAdmins === 0) {
      throw new AppError(409, 'LAST_ADMIN', 'Tidak dapat menonaktifkan admin aktif terakhir');
    }
  }
  if (target.id === adminId && input.status === 'SUSPENDED') {
    throw new AppError(409, 'SELF_SUSPEND', 'Anda tidak dapat menonaktifkan akun sendiri');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: {
        ...(input.role ? { role: input.role } : {}),
        ...(input.status ? { status: input.status } : {})
      }
    });
    if (input.status === 'SUSPENDED') {
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    await writeAudit(
      {
        actorId: adminId,
        action: 'user.update',
        entityType: 'User',
        entityId: userId,
        metadata: { ...input },
        request
      },
      tx
    );
    return user;
  });

  return publicUser(updated);
}

export async function revokeOtherSessions(userId: string, currentSessionId: string) {
  await revokeAllUserSessions(userId, currentSessionId);
}
