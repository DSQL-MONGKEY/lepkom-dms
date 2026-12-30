import { describe, expect, it } from 'vitest';
import {
  auditKeysetWhere,
  buildAuditPageHref,
  decodeAuditCursor,
  encodeAuditCursor,
  parseAuditPageNumber,
  resolveAuditPage
} from './audit-pagination';

describe('audit cursor pagination', () => {
  const cursor = { createdAt: new Date('2026-12-30T08:15:30.000Z'), id: 'log_abc123' };

  it('round-trips a cursor and survives URLSearchParams encoding', () => {
    const encoded = encodeAuditCursor(cursor);
    expect(encoded).not.toContain('log_abc123');
    const href = buildAuditPageHref({ cursor, direction: 'after', page: 3 });
    const url = new URL(href, 'http://localhost');
    expect(url.searchParams.get('page')).toBe('3');
    expect(decodeAuditCursor(url.searchParams.get('after') ?? undefined)).toEqual(cursor);
  });

  it('rejects malformed, oversized, or incomplete cursors', () => {
    expect(decodeAuditCursor(undefined)).toBeNull();
    expect(decodeAuditCursor('')).toBeNull();
    expect(decodeAuditCursor('not-valid-base64-json')).toBeNull();
    expect(
      decodeAuditCursor(Buffer.from('{"t":"bukan-tanggal","id":"x"}').toString('base64url'))
    ).toBeNull();
    expect(
      decodeAuditCursor(Buffer.from('{"t":"2026-12-30T08:15:30.000Z"}').toString('base64url'))
    ).toBeNull();
    expect(decodeAuditCursor('a'.repeat(600))).toBeNull();
  });

  it('uses the first valid cursor and falls back to page 1 for invalid input', () => {
    expect(resolveAuditPage({})).toEqual({ direction: 'initial', cursor: null, page: 1 });
    expect(resolveAuditPage({ after: encodeAuditCursor(cursor), page: '2' })).toEqual({
      direction: 'after',
      cursor,
      page: 2
    });
    expect(resolveAuditPage({ before: encodeAuditCursor(cursor), page: '4' })).toEqual({
      direction: 'before',
      cursor,
      page: 4
    });
    expect(resolveAuditPage({ after: 'rusak', page: '9' })).toEqual({
      direction: 'initial',
      cursor: null,
      page: 1
    });
  });

  it('clamps page numbers to safe positive integers', () => {
    expect(parseAuditPageNumber(undefined)).toBe(1);
    expect(parseAuditPageNumber('0')).toBe(1);
    expect(parseAuditPageNumber('-3')).toBe(1);
    expect(parseAuditPageNumber('2.5')).toBe(1);
    expect(parseAuditPageNumber('abc')).toBe(1);
    expect(parseAuditPageNumber('999999999999')).toBe(1_000_000);
    expect(parseAuditPageNumber(['7'])).toBe(7);
  });

  it('builds tuple-comparison predicates matching the composite index order', () => {
    expect(auditKeysetWhere(cursor, 'after')).toEqual({
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } }
      ]
    });
    expect(auditKeysetWhere(cursor, 'before')).toEqual({
      OR: [
        { createdAt: { gt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { gt: cursor.id } }
      ]
    });
  });
});
