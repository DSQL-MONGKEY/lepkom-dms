export const roleLabels: Record<string, string> = {
  ADMIN: 'Admin',
  STAFF: 'Staff',
  ASSISTANT: 'Asisten'
};

export const workspaceRoleLabels: Record<string, string> = {
  LEAD: 'Lead',
  REVIEWER: 'Reviewer',
  AUDITOR: 'Auditor',
  CONTRIBUTOR: 'Kontributor',
  VIEWER: 'Pengamat'
};

export const workItemKindLabels: Record<string, string> = {
  CONTENT: 'Konten / Bab',
  REVIEW: 'Review',
  AUDIT: 'Audit',
  FINAL: 'Finalisasi',
  OTHER: 'Lainnya'
};

export const workItemStatusLabels: Record<string, string> = {
  TODO: 'Belum mulai',
  IN_PROGRESS: 'Dikerjakan',
  SUBMITTED: 'Menunggu review',
  CHANGES_REQUESTED: 'Perlu revisi',
  APPROVED: 'Disetujui',
  BLOCKED: 'Terhambat',
  CANCELLED: 'Dibatalkan'
};

export const submissionStatusLabels: Record<string, string> = {
  SUBMITTED: 'Menunggu review',
  APPROVED: 'Disetujui',
  CHANGES_REQUESTED: 'Perlu revisi',
  SUPERSEDED: 'Digantikan'
};

export const workspaceStatusLabels: Record<string, string> = {
  OPEN: 'MR terbuka',
  PUBLISHED: 'Sudah digabung',
  CANCELLED: 'Ditutup'
};

export const shareModeLabels: Record<string, string> = {
  PINNED: 'Versi terpin',
  LATEST: 'Versi aktif terbaru'
};

export const previewStatusLabels: Record<string, string> = {
  NOT_APPLICABLE: 'Tidak memerlukan konversi',
  PENDING: 'Menunggu antrean',
  PROCESSING: 'Sedang diproses',
  READY: 'Siap',
  FAILED: 'Gagal dibuat'
};

export type BadgeTone = 'default' | 'secondary' | 'outline' | 'destructive';

export function workItemStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'APPROVED':
      return 'default';
    case 'SUBMITTED':
    case 'IN_PROGRESS':
      return 'secondary';
    case 'CHANGES_REQUESTED':
      return 'destructive';
    default:
      return 'outline';
  }
}

export function submissionStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'APPROVED':
      return 'default';
    case 'SUBMITTED':
      return 'secondary';
    case 'CHANGES_REQUESTED':
      return 'destructive';
    default:
      return 'outline';
  }
}

export function workspaceStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'OPEN':
      return 'default';
    case 'PUBLISHED':
      return 'secondary';
    default:
      return 'outline';
  }
}

export function previewStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'READY':
    case 'NOT_APPLICABLE':
      return 'secondary';
    case 'FAILED':
      return 'destructive';
    default:
      return 'outline';
  }
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta'
});

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta'
});

export function formatDate(value: Date | string | null | undefined) {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return dateFormatter.format(date);
}

export function formatDateTime(value: Date | string | null | undefined) {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date);
}
