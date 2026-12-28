import { beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';
import { generateOpaqueToken, hashToken, signAccessToken, verifyAccessToken } from './tokens';

beforeAll(() => {
  process.env.JWT_SECRET ??= 'unit-test-secret-that-is-at-least-32-characters-long';
  process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
  process.env.S3_ENDPOINT ??= 'http://localhost:9000';
  process.env.S3_PUBLIC_ENDPOINT ??= 'http://localhost:9000';
  process.env.S3_BUCKET ??= 'test';
  process.env.S3_ACCESS_KEY ??= 'test';
  process.env.S3_SECRET_KEY ??= 'test-secret';
});

describe('password hashing', () => {
  it('hashes and verifies a password with Argon2id', async () => {
    const hash = await hashPassword('rahasia-yang-kuat');
    expect(hash).not.toContain('rahasia-yang-kuat');
    expect(await verifyPassword(hash, 'rahasia-yang-kuat')).toBe(true);
    expect(await verifyPassword(hash, 'password-salah')).toBe(false);
  });

  it('produces different hashes for the same password (salted)', async () => {
    const a = await hashPassword('sama-persis-123');
    const b = await hashPassword('sama-persis-123');
    expect(a).not.toBe(b);
  });
});

describe('opaque tokens and JWT', () => {
  it('generates unguessable tokens and hashes them deterministically', () => {
    const a = generateOpaqueToken();
    const b = generateOpaqueToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(40);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(a);
  });

  it('signs and verifies a short-lived access token', async () => {
    const token = await signAccessToken({
      userId: 'user-1',
      sessionId: 'session-1',
      role: 'STAFF'
    });
    const payload = await verifyAccessToken(token);
    expect(payload).toEqual({ userId: 'user-1', sessionId: 'session-1', role: 'STAFF' });
  });

  it('rejects tampered tokens', async () => {
    const token = await signAccessToken({
      userId: 'user-1',
      sessionId: 'session-1',
      role: 'STAFF'
    });
    const tampered = `${token.slice(0, -2)}xx`;
    expect(await verifyAccessToken(tampered)).toBeNull();
    expect(await verifyAccessToken('not-a-jwt')).toBeNull();
  });
});
