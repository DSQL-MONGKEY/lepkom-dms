import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Email tidak valid'));
const password = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .max(200, 'Password terlalu panjang');

export const devLoginSchema = z.object({
  userId: z.string().min(1)
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password wajib diisi').max(200)
});

export const passwordFormSchema = z.object({ password });

export const acceptInviteSchema = z.object({
  token: z.string().min(20),
  password
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password
});

export const createInviteSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email,
  role: z.enum(['ADMIN', 'STAFF', 'ASSISTANT']).default('ASSISTANT')
});

export const updateUserSchema = z.object({
  role: z.enum(['ADMIN', 'STAFF', 'ASSISTANT']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional()
});

export const moduleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode minimal 2 karakter')
    .max(40)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
      'Kode hanya boleh huruf, angka, titik, underscore, dan strip'
    ),
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(180),
  category: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(4000).optional().nullable()
});

export const updateModuleSchema = moduleSchema.partial().extend({
  archived: z.boolean().optional()
});

export const shareSchema = z.object({
  mode: z.enum(['PINNED', 'LATEST']),
  versionId: z.string().optional().nullable(),
  allowDownload: z.boolean().default(false),
  expiresAt: z.coerce.date().nullable().optional()
});

export const uploadInitSchema = z.object({
  filename: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  purpose: z.enum(['SUBMISSION', 'RELEASE_CANDIDATE', 'VERSION'])
});

export const importVersionSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  changeSummary: z.string().trim().min(3, 'Ringkasan perubahan minimal 3 karakter').max(2000),
  fileId: z.string().min(1),
  makeActive: z.boolean().default(true),
  parentVersionId: z.string().min(1).nullable().optional()
});

export const createWorkspaceSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(180),
  scope: z.string().trim().min(5, 'Scope minimal 5 karakter').max(4000),
  targetYear: z.coerce.number().int().min(2000).max(2100),
  dueDate: z.coerce.date().nullable().optional()
});

export const addMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['LEAD', 'REVIEWER', 'AUDITOR', 'CONTRIBUTOR', 'VIEWER'])
});

export const createWorkItemSchema = z.object({
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(180),
  description: z.string().trim().max(4000).optional().nullable(),
  kind: z.enum(['CONTENT', 'REVIEW', 'AUDIT', 'FINAL', 'OTHER']).default('CONTENT'),
  assigneeId: z.string().nullable().optional(),
  required: z.boolean().default(true),
  dueDate: z.coerce.date().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional()
});

export const updateWorkItemSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  kind: z.enum(['CONTENT', 'REVIEW', 'AUDIT', 'FINAL', 'OTHER']).optional(),
  assigneeId: z.string().nullable().optional(),
  required: z.boolean().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  action: z.enum(['REOPEN', 'CANCEL']).optional()
});

export const createSubmissionSchema = z.object({
  fileId: z.string().min(1),
  note: z.string().trim().max(2000).optional().nullable()
});

export const reviewSchema = z
  .object({
    decision: z.enum(['APPROVED', 'CHANGES_REQUESTED']),
    note: z.string().trim().max(2000).optional().nullable()
  })
  .superRefine((value, context) => {
    if (value.decision === 'CHANGES_REQUESTED' && !value.note) {
      context.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Catatan wajib diisi bila meminta revisi'
      });
    }
  });

export const createCandidateSchema = z.object({
  fileId: z.string().min(1),
  note: z.string().trim().min(3, 'Ringkasan perubahan minimal 3 karakter').max(4000)
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ModuleInput = z.infer<typeof moduleSchema>;
