# AGENTS.md — LepKom DMS

Panduan ini menjelaskan arsitektur, konvensi, dan jebakan penting proyek. Baca sebelum mengubah kode.

## Ringkasan

LepKom DMS adalah Document Management System internal untuk modul kursus LepKom: versioning modul, ruang revisi kolaboratif, submission + approval, publish versi, preview PDF, dan share publik.

- **Framework:** Next.js 16 App Router, React 19, TypeScript 7
- **UI:** Tailwind CSS v4, shadcn/ui (Base UI primitive, `render` prop), TanStack Query + TanStack Form + Zod
- **Data:** Prisma 7 (`prisma-client` generator, output `src/generated/prisma`) + PostgreSQL via `@prisma/adapter-pg`; migrasi ada di `prisma/migrations`
- **Storage:** S3-compatible (RustFS 1.1.0 di Compose; API S3 standar via AWS SDK v3)
- **Dokumen:** Gotenberg (LibreOffice) untuk DOCX/DOC → PDF; worker terpisah di `src/worker/index.ts`
- **Auth:** internal (tanpa Clerk/OAuth). Argon2id + JWT akses pendek di memori + refresh token opaque di cookie HttpOnly + tabel `Session`
- **Infra:** Docker Compose dev di `docker-compose.yml` (port app 3100), produksi di `docker-compose.prod.yml` + Caddy

## Perintah

```bash
docker compose up -d --build          # stack dev (app :3100, db :55432, RustFS :9000/:9001, Gotenberg :3101, Mailpit :8025)
docker compose exec app bun run db:bootstrap-admin   # admin pertama -> cetak invite URL
bun run dev             # host-only; butuh service di .env
bun run worker          # host-only worker preview
bun run typecheck
bun run lint
bun run test
bun run test:e2e        # butuh stack Docker hidup; seed otomatis + data demo dibiarkan
bun run db:seed:e2e     # seed akun uji saja
bun run build
bun run db:migrate      # dev migration
bun run db:deploy       # production/deploy migration
```

Package manager: **Bun** (lockfile `bun.lock`). Format: `bun run format` (oxfmt, single quote, 2 spasi, tanpa trailing comma).

## Struktur

```
prisma/schema.prisma      model + enum; invariant khusus ditambahkan manual di SQL migrasi
prisma/migrations/        jangan ubah migrasi yang sudah diterapkan; buat migrasi baru
src/app/(auth)/           login, forgot/reset password, accept invite
src/app/dashboard/        halaman internal (layout memanggil requirePageUser)
src/app/s/[token]/        halaman publik read-only untuk share link
src/app/api/              route handler tipis: auth -> validasi -> service -> JSON
src/features/<fitur>/     komponen klien per fitur; form memakai useAppForm
src/server/               domain & infrastruktur server-only
  auth/                   password, tokens (JWT/opaque), session cookie, service, access (RBAC)
  modules.ts              modul, versi, impor (+parent opsional), aktivasi, share link
  workspaces.ts           workspace, anggota, item, submission, review, kandidat, publish
  files.ts                init/finalize upload, validasi file, attach ke domain
  file-access.ts          otorisasi preview/download internal
  storage.ts              S3 client, presign, bucket + CORS
  email.ts, audit.ts, http.ts, errors.ts
src/worker/index.ts       loop job preview (klaim PENDING -> PROCESSING -> READY/FAILED)
src/lib/                  env (zod), db singleton, api-client (access token di memori), validation, labels
src/components/           layout, file-links, confirm-button, status-states, ui shadcn, forms
src/generated/prisma/     hasil generate — JANGAN diedit, tidak di-commit
```

## Auth & otorisasi (penting)

- Login (`POST /api/auth/login`) membuat baris `Session`, mengembalikan `accessToken` JWT (default 15 menit) di body dan men-set cookie `lepkom_dms_refresh` (opaque, HttpOnly, SameSite=Lax, path `/`).
- Browser menyimpan access JWT **hanya di memori** (`src/lib/api-client.ts`). Setiap request API memakai `Authorization: Bearer`. Bila access token habis, `apiClient` memanggil `/api/auth/refresh` (cookie) lalu mengulang request sekali.
- Server Component membaca cookie refresh lewat `getServerUser()` / `requirePageUser()` / `requirePageAdmin()` di `src/server/auth/session.ts`.
- Route handler wajib memanggil `requireApiUser(request)` (melempar `AppError(401)`), lalu cek role/akses. `runApi()` membungkus error menjadi JSON `{ error, code }`.
- Mutasi yang mengandalkan cookie (login, refresh, logout, accept invite, reset) memanggil `assertSameOrigin(request)`. Mutasi terautentikasi lain memakai Bearer sehingga tidak rentan CSRF cookie.
- Dev login (`/dev-login`, `POST /api/auth/dev-login`, `devLogin()`): hanya aktif bila `NODE_ENV === 'development'` **dan** `ENABLE_DEV_LOGIN=true` (`isDevLoginEnabled()` / `canUseDevLogin()`). Route + API mengembalikan 404 saat nonaktif; production selalu tertutup. Logout mengembalikan `redirectTo` (`/dev-login` saat dev aktif, selain itu `/login`) dan `logoutClient()` memakainya. Jangan pernah melonggarkan guard ini atau menambah tombol dev login tanpa kondisi server.
- Access token hanya membuktikan sesi; **role selalu dibaca ulang dari database**, jadi perubahan role/nonaktif user berlaku langsung. Logout/revoke mengisi `Session.revokedAt`.
- Role global: `ADMIN`, `STAFF`, `ASSISTANT`. Peran workspace: `LEAD`, `REVIEWER`, `AUDITOR`, `CONTRIBUTOR`, `VIEWER`.
- Approval sah bila: workspace OPEN, submission masih `SUBMITTED`, bukan pengunggah, dan user `ADMIN` (override tercatat) atau STAFF dengan membership `LEAD`/`REVIEWER`.
- Jangan hanya mengandalkan UI untuk menyembunyikan aksi. Semua aturan ada di service/server.

## Domain invariants

- `Module` = identitas jangka panjang; `ModuleVersion` = snapshot terbit immutable (commit): nomor versi berurutan per modul, tahun terpisah, `source` WORKSPACE/IMPORT, `isActive` (label AKTIF/main).
- `RevisionWorkspace` = merge request: `sequenceNo` unik per modul (`!1`, `!2`, …), `basedOnVersionId` sebagai parent, `OPEN` = MR terbuka, `PUBLISHED` = sudah digabung, `CANCELLED` = ditutup tanpa merge. Alokasi `sequenceNo` dilakukan di transaksi yang mengunci baris `Module`.
- Satu versi aktif per modul dan satu workspace OPEN per modul ditegakkan oleh **partial unique index** di `prisma/migrations/20261227164213_init/migration.sql` (plus transaksi + row lock di service). Jangan hapus index itu.
- Publish: kunci workspace (`SELECT ... FOR UPDATE`), kunci modul, pastikan versi aktif masih sama dengan `basedOnVersionId`, semua item wajib APPROVED, kandidat READY ada. Publish membuat `ModuleVersion` baru, menandai kandidat PUBLISHED, workspace PUBLISHED, dan audit dalam satu transaksi.
- Reopen item APPROVED: submission APPROVED lama menjadi SUPERSEDED dan kandidat READY menjadi SUPERSEDED sehingga file final harus diunggah ulang.
- Batalkan workspace: kandidat READY menjadi SUPERSEDED, status CANCELLED.
- Submission, kandidat rilis, dan versi terbit tidak pernah menimpa file. Satu file hanya boleh dipakai satu entitas domain (`sourceFileId @unique`).
- Edit metadata modul tidak mengubah snapshot `ModuleVersion.title` / `changeSummary`.
- Role yang di-assign ke work item harus anggota workspace. User dengan membership `VIEWER` tidak boleh submit.
- Impor versi adalah satu-satunya jalur tanpa workspace (`source = IMPORT`), mendukung `.docx`, `.doc`, `.pdf`, dengan `parentVersionId` opsional. Default impor **tidak** memakai versi aktif sebagai induk; arsip mandiri punya `basedOnVersionId = null`.
- Share link: token acak 32 byte, DB hanya menyimpan SHA-256 (`tokenHash`); token asli hanya dikembalikan sekali saat create. Mode `PINNED` butuh `versionId`; `LATEST` me-resolve versi aktif saat diakses. Modul diarsipkan membuat link publik mati.
- File akses: versi terbit boleh dilihat semua user aktif; submission/kandidat hanya staff atau anggota workspace; workspace PUBLISHED boleh dilihat semua user internal (jejak revisi) tetapi hanya lead/admin yang mengelola saat masih OPEN.

## Upload, storage, preview

- Browser: `uploadFile(file, purpose)` di `src/lib/api-client.ts`: `POST /api/uploads/init` → `PUT` ke presigned URL → domain endpoint memanggil `attachableFile()` yang memverifikasi object, ukuran, magic bytes DOCX/PDF, SHA-256, dan mengubah status `UPLOADED`.
- `purpose`: `SUBMISSION`/`RELEASE_CANDIDATE` hanya `.docx`/`.pdf`; `VERSION` juga `.doc`.
- `FileObject.previewStatus`: PDF `NOT_APPLICABLE` (preview memakai file sendiri); DOCX/DOC `PENDING` → worker mengonversi via Gotenberg → membuat `FileObject` turunan (`purpose = PREVIEW`) dan mengisi `previewId`, `READY`; gagal → `FAILED` + `previewError`.
- Worker mengambil job `PENDING`, klaim dengan `updateMany` bersyarat, reset `PROCESSING` saat start. Hanya satu worker diasumsikan. Retry manual via `POST /api/files/[fileId]/retry-preview`.
- RustFS + AWS SDK v3: `requestChecksumCalculation` / `responseChecksumValidation` harus `WHEN_REQUIRED`. Tanpa ini SDK menandatangani checksum body kosong pada presigned PUT dan RustFS menolak dengan `BadDigest`.
- `ensureBucketReady()` membuat bucket dan CORS untuk origin `APP_URL`; CORS juga diatur di RustFS. Di produksi, S3 API diekspos lewat Caddy di `S3_PUBLIC_DOMAIN`, sedangkan endpoint internal memakai `http://rustfs:9000`.
- Jangan menambahkan `import 'server-only'` ke `src/server/storage.ts`; modul ini diimpor worker (`tsx`) di luar bundler Next dan `server-only` akan melempar error.

## Konvensi UI

- Bahasa UI: Indonesia. Kode/domain: Inggris.
- Halaman internal: server component, ambil user via `requirePageUser()`, query Prisma langsung untuk reads, render `PageContainer` (`pageTitle`, `pageDescription`, `pageHeaderAction`).
- Mutasi dari browser: komponen klien memanggil `apiClient`/`uploadFile`, menampilkan `toast` (sonner), lalu `router.refresh()` (atau `router.push` + refresh). Pola ini dipilih agar halaman tetap server-rendered; tidak semua list memakai React Query.
- Form: `useAppForm` (`src/lib/form.ts`) + `form.AppField` + field components (`TextField`, `TextareaField`, `SelectField`, `SwitchField`, `CheckboxField`). Skema form yang memakai `type='number'` harus `z.number()` (bukan `z.coerce.number()`), agar tipe input/output cocok dengan TanStack Form. Aksi kecil (review, dialog konfirmasi) boleh `useState`.
- Ikon **hanya** dari `@/components/icons`; tambahkan impor Tabler + key di `src/components/icons.tsx`.
- Jangan memakai warna mentah Tailwind (`bg-sky-500`); gunakan token tema (`bg-primary`, `text-muted-foreground`, `bg-destructive/10`, dst). Aturan `shadcn/no-raw-colors` dan `shadcn/no-unknown-classes` wajib lolos.
- Konfirmasi aksi destruktif: `ConfirmButton` (`src/components/confirm-button.tsx`). Link bergaya tombol: `<Button render={<Link ... />}>` atau `buttonVariants`.
- Grafik rilis: `src/features/modules/lib/release-graph.ts` (`layoutReleaseGraph`, pure + unit test) dan `src/features/modules/components/release-graph.tsx` (SVG lane + baris commit/MR). Jangan mengubah urutan parent-sebelum-child: node terbaru di atas, induk selalu di bawah. Halaman workspace memakai layout MR 2 kolom (kiri: scope, commit submission, item; kanan: merge box + checks, anggota).
- Warna lane memakai `--chart-1..5`/`--primary`; jangan hardcode warna.
- `jsx-a11y/control-has-associated-label` dinonaktifkan per-file pada halaman yang memakai komponen Base UI dengan `render` prop karena false positive; kontrol ikon-only tetap wajib punya `aria-label`.
- File preview/download internal: tautan ke `/api/files/[id]/preview` atau `/download` (redirect ke presigned URL). Publik: `/api/public/share/[token]/preview|download`.
- Navigasi viewer PDF (`iframe`/tab baru) tidak mengirim Bearer; route GET `/api/files/[id]/preview` dan `/download` memakai `requireFileAccessUser()` yang menerima Bearer **atau** cookie sesi refresh. Jangan kembali memakai `requireApiUser()` di dua route itu; route mutasi tetap Bearer.
- Audit trail (`/dashboard/audit`): 10 baris per halaman memakai keyset pagination `(createdAt DESC, id DESC)` di `src/features/audit/lib/audit-pagination.ts` + index `AuditLog_createdAt_id_idx`. Ambil `limit + 1` untuk `hasNext`, tanpa `COUNT(*)` dan tanpa `OFFSET`; jangan ganti ke offset pagination. Cursor `after` = log lebih lama, `before` = log lebih baru (query asc lalu dibalik). Cursor rusak diabaikan dan kembali ke halaman 1.

## Database & Prisma

- Generated client berada di `src/generated/prisma` (gitignored, dibuat oleh `prisma generate`, juga via `postinstall`).
- Setelah mengubah `schema.prisma`: `bunx prisma migrate dev --name <nama>` (DB dev harus jalan) lalu `bunx prisma generate`. Jangan memakai `db push` untuk perubahan yang akan di-commit.
- Gunakan `prisma.$transaction` + row lock untuk transisi status (publish, activate, submit, review, reopen). Jangan membaca status lalu update tanpa pengecekan di transaksi.
- Kolom bernama `_count`, `_max` dari Prisma memicu warning lint `no-underscore-dangle`; itu wajar (warning, bukan error).
- Jangan menamai variabel `module` di file yang diproses Next (aturan `next/no-assign-module-variable`); gunakan `moduleRecord`/`created`.

## Testing & kualitas

- `bun run test` menjalankan Vitest (`src/server/auth/auth.test.ts`, `src/lib/validation.test.ts`). Test unit tidak butuh DB.
- `bun run test:e2e` menjalankan Playwright (`e2e/revision-flow.spec.ts`) terhadap stack Docker di `http://localhost:3100`: login 4 role, impor DOCX + preview worker, workspace, submission, approval, publish, share publik. Global setup memanggil `bun run db:seed:e2e`.
- `bun run db:seed:e2e` (`scripts/seed-e2e-users.ts`) melakukan upsert akun `*.e2e@lepkom.local` (password `LepKomE2E123!`) dan memanggil `cleanupE2eDemoData()` yang **hanya** menghapus modul ber-kode `E2E-*` beserta file terkaitnya. Modul/user lain tidak boleh ikut terhapus.
- E2E sengaja membiarkan data demo terakhir untuk dilihat manual; URL dicetak di output test. Jangan menambah cleanup total DB di test.
- Playwright memakai `e2e/fixtures/modul-contoh.docx`; `playwright-report/` dan `test-results/` di-gitignore.
- Sebelum commit: `bun run typecheck && bun run lint && bun run test && bun run build`; untuk perubahan UI/domain, jalankan juga `bun run test:e2e` dengan stack hidup.
- Jangan commit `.env`, `.env.production`, `backups/`, `src/generated/prisma`, `playwright-report/`, `test-results/`, atau file upload.

## Deployment

- `Dockerfile` multi-stage: `deps` (Bun install) → `builder` (Next build, env dummy untuk build) → `runner` (Next standalone, non-root) dan target `worker` (Node + tsx + Prisma CLI + source).
- `docker-compose.prod.yml`: Caddy (TLS) → app; domain kedua → RustFS S3; PostgreSQL/RustFS/Gotenberg tidak dipublikasikan ke host; service `migrate` berjalan sebelum app/worker.
- Backup: `./scripts/backup.sh` (pg_dump + `rc mirror`), lalu salin `backups/` ke offsite terenkripsi. Detail restore ada di `docs/deployment.md`.
- Jangan menaikkan `rustfs/rustfs` tanpa uji upload, presign PUT/GET, CORS, dan mirror. Versi dipin di Compose.
