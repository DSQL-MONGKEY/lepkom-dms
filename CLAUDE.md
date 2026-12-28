# CLAUDE.md

LepKom DMS — Next.js 16 + Prisma 7 + PostgreSQL + S3-compatible (RustFS) + Gotenberg.

## Wajib dibaca

- **[AGENTS.md](./AGENTS.md)** — arsitektur, auth internal, domain invariants, upload/preview, konvensi UI, deployment.
- **[README.md](./README.md)** — cara menjalankan stack development dan ringkasan fitur.
- **[docs/deployment.md](./docs/deployment.md)** — produksi VPS, backup/restore.
- **[docs/testing.md](./docs/testing.md)** — Playwright E2E, akun uji, dan data demo.
- **[docs/forms.md](./docs/forms.md)**, **[docs/themes.md](./docs/themes.md)** — sistem form dan tema.

## Aturan kritis

- **Auth internal, bukan Clerk.** Server page: `requirePageUser()`; API: `requireApiUser()` + cek role/akses. Access JWT hanya di memori browser; refresh token opaque di cookie HttpOnly; role selalu dari DB.
- **Prisma**: generated client di `src/generated/prisma` (gitignored). Perubahan schema lewat `prisma migrate dev`, jangan `db push`. Partial unique index (satu versi aktif, satu workspace OPEN) wajib dipertahankan.
- **Transisi domain** (submit, review, reopen, publish, activate, cancel) harus lewat service di `src/server/*` dengan transaksi + row lock. Jangan menimpa file/versi terbit.
- **Approval** hanya staff non-pengunggah (LEAD/REVIEWER) atau ADMIN override tercatat. Item APPROVED harus di-reopen dulu sebelum revisi.
- **Upload**: presigned PUT via `uploadFile()`; validasi dan attach di server. Worker mengonversi DOCX→PDF via Gotenberg. Jangan tambah `server-only` ke `src/server/storage.ts` (dipakai worker).
- **RustFS**: AWS SDK harus `requestChecksumCalculation: 'WHEN_REQUIRED'` agar presigned PUT tidak membawa checksum body kosong.
- **UI/forms**: `useAppForm` + field components; form schema angka memakai `z.number()`, bukan `z.coerce.number()`. Ikon hanya dari `@/components/icons`. Tanpa warna Tailwind mentah. Konfirmasi destruktif pakai `ConfirmButton`.
- **Mutasi klien**: `apiClient`/`uploadFile` → toast → `router.refresh()`/`router.push`.
- **Verifikasi**: `bun run typecheck && bun run lint && bun run test && bun run build`. Untuk alur domain: `bun run test:e2e` (butuh stack Docker hidup; seed akun otomatis lewat `bun run db:seed:e2e`, data demo `E2E-*` dibiarkan untuk dilihat).
- **Jangan commit** `.env*` (kecuali contoh), `backups/`, `src/generated/prisma`, atau file upload.
