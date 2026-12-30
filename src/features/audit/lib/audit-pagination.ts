export const AUDIT_PAGE_SIZE = 10;

const MAX_CURSOR_LENGTH = 512;
const MAX_PAGE = 1_000_000;

export type AuditCursor = {
  createdAt: Date;
  id: string;
};

export type AuditPageDirection = 'initial' | 'after' | 'before';

export type RawAuditSearchParams = {
  after?: string | string[];
  before?: string | string[];
  page?: string | string[];
};

export type ResolvedAuditPage = {
  direction: AuditPageDirection;
  cursor: AuditCursor | null;
  page: number;
};

function singleValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseAuditPageNumber(raw: string | string[] | undefined): number {
  const value = Number(singleValue(raw));
  if (!Number.isInteger(value) || value < 1) return 1;
  return Math.min(value, MAX_PAGE);
}

export function encodeAuditCursor(cursor: AuditCursor): string {
  return Buffer.from(
    JSON.stringify({ t: cursor.createdAt.toISOString(), id: cursor.id }),
    'utf8'
  ).toString('base64url');
}

export function decodeAuditCursor(raw: string | string[] | undefined): AuditCursor | null {
  const value = singleValue(raw);
  if (!value || value.length > MAX_CURSOR_LENGTH) return null;

  try {
    const json = Buffer.from(value, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.t !== 'string' || typeof record.id !== 'string' || record.id.length === 0) {
      return null;
    }
    const createdAt = new Date(record.t);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: record.id };
  } catch {
    return null;
  }
}

export function resolveAuditPage(params: RawAuditSearchParams): ResolvedAuditPage {
  const after = decodeAuditCursor(params.after);
  const before = decodeAuditCursor(params.before);
  const page = parseAuditPageNumber(params.page);

  // Cursor rusak/asing diabaikan: tampilkan halaman pertama, bukan error 500.
  if (after && !before) return { direction: 'after', cursor: after, page };
  if (before && !after) return { direction: 'before', cursor: before, page };
  return { direction: 'initial', cursor: null, page: 1 };
}

/**
 * Keyset filter untuk urutan (createdAt DESC, id DESC).
 * `after` mengambil log yang lebih lama; `before` mengambil log yang lebih baru.
 */
export function auditKeysetWhere(cursor: AuditCursor, direction: 'after' | 'before') {
  const comparator = direction === 'after' ? 'lt' : 'gt';
  return {
    OR: [
      { createdAt: { [comparator]: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { [comparator]: cursor.id } }
    ]
  };
}

export function buildAuditPageHref(input: {
  cursor: AuditCursor;
  direction: 'after' | 'before';
  page: number;
}): string {
  const params = new URLSearchParams();
  params.set(input.direction, encodeAuditCursor(input.cursor));
  params.set('page', String(Math.max(1, input.page)));
  return `/dashboard/audit?${params.toString()}`;
}
