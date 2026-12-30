import { z } from 'zod';
import { canUseDevLogin } from './dev-login';

const booleanString = z
  .string()
  .optional()
  .transform((value) => value?.toLowerCase() === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.string().min(1).default('http://localhost:3000'),
  ENABLE_DEV_LOGIN: booleanString,
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET minimal 32 karakter'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  INVITE_TTL_HOURS: z.coerce.number().int().positive().default(72),
  RESET_TTL_MINUTES: z.coerce.number().int().positive().default(60),
  S3_ENDPOINT: z.string().min(1),
  S3_PUBLIC_ENDPOINT: z.string().min(1),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().max(250).default(50),
  GOTENBERG_URL: z.string().min(1).default('http://localhost:3001'),
  DOCX_PREVIEW_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: booleanString,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('LepKom DMS <noreply@lepkom.local>')
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}

export function getMaxUploadBytes() {
  return getEnv().MAX_UPLOAD_MB * 1024 * 1024;
}

export function isDevLoginEnabled(): boolean {
  return canUseDevLogin(getEnv());
}
