import { NextRequest, NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import { AppError } from './errors';
import { getEnv } from '@/lib/env';

export async function runApi(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    console.error('[api] unhandled error', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada server', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Body request tidak valid');
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      firstIssue
        ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}`
        : 'Input tidak valid'
    );
  }
  return parsed.data;
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || null;
  return request.headers.get('x-real-ip');
}

export function getUserAgent(request: Request) {
  return request.headers.get('user-agent')?.slice(0, 500) || null;
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return;

  const appOrigin = new URL(getEnv().APP_URL).origin;
  if (origin !== appOrigin) {
    throw new AppError(403, 'INVALID_ORIGIN', 'Origin request tidak diizinkan');
  }
}

export function noStoreJson<T>(body: T, init?: { status?: number }) {
  const response = NextResponse.json(body, { status: init?.status ?? 200 });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export function getBearerToken(request: NextRequest) {
  const value = request.headers.get('authorization');
  if (!value?.startsWith('Bearer ')) return null;
  return value.slice('Bearer '.length).trim() || null;
}
