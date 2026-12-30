import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { AppError } from '@/server/errors';
import { getBearerToken } from '@/server/http';
import type { SessionUser } from '@/types/auth';
import { generateOpaqueToken, hashToken, verifyAccessToken } from './tokens';

export const REFRESH_COOKIE = 'lepkom_dms_refresh';

export type AuthUser = SessionUser;

function toAuthUser(user: SessionUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status
  };
}

export async function createSession(
  userId: string,
  meta?: { ip?: string | null; userAgent?: string | null }
) {
  const env = getEnv();
  const token = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      ipAddress: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null
    }
  });

  return { token, session, expiresAt };
}

export function setRefreshCookie(response: NextResponse, token: string, expiresAt: Date) {
  const env = getEnv();
  response.cookies.set(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt
  });
}

export function clearRefreshCookie(response: NextResponse) {
  const env = getEnv();
  response.cookies.set(REFRESH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0
  });
}

export async function resolveRefreshSession(
  token: string | undefined,
  options?: { touch?: boolean }
) {
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  });

  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (session.user.status !== 'ACTIVE') return null;

  if (options?.touch) {
    void prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  }

  return session;
}

export function sessionUser(session: { user: Parameters<typeof toAuthUser>[0] }) {
  return toAuthUser(session.user);
}

export async function getServerSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(REFRESH_COOKIE)?.value;
  const session = await resolveRefreshSession(token);
  if (!session) return null;
  return { session, user: toAuthUser(session.user) };
}

export async function getServerUser(): Promise<AuthUser | null> {
  return (await getServerSession())?.user ?? null;
}

export async function requirePageUser(): Promise<AuthUser> {
  const user = await getServerUser();
  if (!user) redirect('/login');
  return user;
}

export async function requirePageAdmin(): Promise<AuthUser> {
  const user = await requirePageUser();
  if (user.role !== 'ADMIN') redirect('/dashboard');
  return user;
}

export async function authenticateRequest(request: NextRequest): Promise<AuthUser | null> {
  const token = getBearerToken(request);
  if (!token) return null;
  const payload = await verifyAccessToken(token);
  if (!payload) return null;

  const session = await prisma.session.findUnique({
    where: { id: payload.sessionId },
    include: { user: true }
  });
  if (!session || session.revokedAt) return null;
  if (session.userId !== payload.userId) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (session.user.status !== 'ACTIVE') return null;

  return toAuthUser(session.user);
}

export async function requireApiUser(request: NextRequest): Promise<AuthUser> {
  const user = await authenticateRequest(request);
  if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Sesi tidak valid atau telah berakhir');
  return user;
}

/**
 * Untuk navigasi browser (iframe/new tab) yang tidak bisa mengirim header Bearer:
 * preview/download file internal mengautentikasi lewat cookie sesi refresh.
 * Mutasi tetap wajib memakai Bearer.
 */
export async function requireFileAccessUser(request: NextRequest): Promise<AuthUser> {
  const bearerUser = await authenticateRequest(request);
  if (bearerUser) return bearerUser;

  const token = request.cookies.get(REFRESH_COOKIE)?.value;
  const session = await resolveRefreshSession(token);
  if (!session) throw new AppError(401, 'UNAUTHORIZED', 'Sesi tidak valid atau telah berakhir');
  return sessionUser(session);
}

export async function revokeSessionByToken(token: string | undefined) {
  if (!token) return;
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function revokeAllUserSessions(userId: string, exceptSessionId?: string) {
  await prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {})
    },
    data: { revokedAt: new Date() }
  });
}
