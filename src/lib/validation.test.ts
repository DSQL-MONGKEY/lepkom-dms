import { describe, expect, it } from 'vitest';
import {
  createInviteSchema,
  importVersionSchema,
  moduleSchema,
  reviewSchema,
  shareSchema,
  uploadInitSchema
} from './validation';

describe('domain validation', () => {
  it('normalizes module codes and rejects invalid codes', () => {
    const valid = moduleSchema.parse({ code: ' mk-101 ', title: 'Dasar Komputer' });
    expect(valid.code).toBe('mk-101');
    expect(moduleSchema.safeParse({ code: 'ada spasi', title: 'Judul Valid' }).success).toBe(false);
    expect(moduleSchema.safeParse({ code: 'MK-1', title: 'ab' }).success).toBe(false);
  });

  it('requires a reviewer note when requesting changes', () => {
    expect(reviewSchema.safeParse({ decision: 'CHANGES_REQUESTED', note: '' }).success).toBe(false);
    expect(reviewSchema.safeParse({ decision: 'APPROVED', note: null }).success).toBe(true);
  });

  it('validates sharing modes and version references at schema level', () => {
    const latest = shareSchema.parse({ mode: 'LATEST', allowDownload: true });
    expect(latest.versionId).toBeUndefined();
    expect(shareSchema.safeParse({ mode: 'INVALID' }).success).toBe(false);
  });

  it('normalizes invite emails and restricts roles', () => {
    const invite = createInviteSchema.parse({
      name: 'Staff Baru',
      email: 'Staff@LepKom.local',
      role: 'STAFF'
    });
    expect(invite.email).toBe('staff@lepkom.local');
    expect(
      createInviteSchema.safeParse({ name: 'X', email: 'a@b.c', role: 'SUPERADMIN' }).success
    ).toBe(false);
  });

  it('accepts only supported upload types and positive sizes', () => {
    expect(
      uploadInitSchema.safeParse({ filename: 'bab1.docx', sizeBytes: 1200, purpose: 'SUBMISSION' })
        .success
    ).toBe(true);
    expect(
      uploadInitSchema.safeParse({ filename: 'bab1.docx', sizeBytes: 0, purpose: 'SUBMISSION' })
        .success
    ).toBe(false);
    expect(
      uploadInitSchema.safeParse({ filename: 'bab1.docx', sizeBytes: 1200, purpose: 'PREVIEW' })
        .success
    ).toBe(false);
  });

  it('requires a change summary when importing a version', () => {
    expect(
      importVersionSchema.safeParse({
        year: 2024,
        changeSummary: 'Arsip',
        fileId: 'file-1',
        makeActive: true
      }).success
    ).toBe(true);
    expect(
      importVersionSchema.safeParse({ year: 1990, changeSummary: 'Arsip', fileId: 'file-1' })
        .success
    ).toBe(false);
  });
});
