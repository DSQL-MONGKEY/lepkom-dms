import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { getEnv } from '@/lib/env';
import type { GlobalRole } from '@/generated/prisma/enums';

const ISSUER = 'lepkom-dms';
const AUDIENCE = 'lepkom-dms-web';

export type AccessTokenPayload = {
  userId: string;
  sessionId: string;
  role: GlobalRole;
};

function getSecret() {
  return new TextEncoder().encode(getEnv().JWT_SECRET);
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const env = getEnv();
  return new SignJWT({ sid: payload.sessionId, role: payload.role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_MINUTES}m`)
    .sign(getSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256']
    });

    if (!payload.sub || typeof payload.sid !== 'string' || typeof payload.role !== 'string') {
      return null;
    }

    return {
      userId: payload.sub,
      sessionId: payload.sid,
      role: payload.role as GlobalRole
    };
  } catch {
    return null;
  }
}

export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeTokenEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
