# LepKom DMS

Document Management System untuk **Lembaga Pengembangan dan Komputerisasi (LepKom)**. Aplikasi ini mengelola modul kursus dari tahun 2014 hingga seterusnya, dengan versioning permanen, ruang revisi kolaboratif, approval berjenjang, dan berbagi dokumen ke publik.

## Fitur utama

- **Repositori modul** — identitas modul jangka panjang, versi terbit yang immutable, penanda versi aktif, riwayat semua versi, dan impor arsip lama.
- **Grafik rilis ala Git** — riwayat versi tampil sebagai commit di git log vertikal; setiap revisi berjalan adalah merge request bernomor (`!1`, `!2`, …) dengan branch `revisi/<tahun>`, checks, dan status digabung/ditutup.
- **Merge request** — satu MR terbuka per modul, anggota dengan peran berbeda, item pekerjaan per bab/reviewer/auditor, assignee, tenggat, progres, serta daftar commit dari submission yang disetujui.
- **Submission & approval** — setiap upload menjadi versi baru yang tidak menimpa file lama; staff non-pengunggah menyetujui atau meminta revisi dengan catatan. Self-approval ditolak.
- **Finalisasi & publish** — kandidat rilis diunggah setelah semua item wajib disetujui. Publish membuat versi permanen baru dan menandainya aktif.
- **Preview PDF otomatis** — DOCX dikonversi async menjadi PDF oleh worker + Gotenberg; file asli tetap menjadi acuan resmi.
- **Share publik** — link read-only yang dapat dipin ke versi tertentu atau selalu mengikuti versi aktif, dapat dicabut, diberi masa berlaku, dan diatur izin unduhnya.
- **Auth internal** — undangan admin, password Argon2id, JWT akses berumur pendek di memori, sesi refresh HttpOnly yang tersimpan di database, reset password, dan pencabutan sesi.
- **Audit log** — jejak aksi penting: publish, approval, perubahan akses, dan share. Tabel menampilkan 10 log terbaru per halaman dengan keyset pagination (cursor) dan index komposit agar tetap ringan saat data membesar.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 7 · Tailwind CSS v4 · shadcn/ui (Base UI) · TanStack Query/Form · Prisma 7 + PostgreSQL 17 · RustFS (S3-compatible) · Gotenberg (LibreOffice) · Docker Compose · Caddy di produksi.

> **Catatan RustFS:** MinIO Community menghentikan rilis image dan image Docker Hub-nya sudah tidak tersedia. Karena itu storage S3-compatible yang dipakai adalah [RustFS](https://rustfs.com) (Apache 2.0). Aplikasi hanya memakai API S3 standar, sehingga backend S3 lain tetap dapat dipakai.

## Menjalankan development

Prasyarat: Docker + Docker Compose. Tidak perlu memasang PostgreSQL, Node, atau tools lain di host.

```bash
cp .env.example .env
# Ganti JWT_SECRET, S3_ACCESS_KEY/S3_SECRET_KEY, dan password database.
# Untuk development lokal nilai default di .env.example sudah bisa dipakai.

docker compose up -d --build
```

Buat admin pertama (tanpa password default; perintah mencetak tautan undangan sekali pakai):

```bash
docker compose exec app bun run db:bootstrap-admin
```

Buka tautan undangan yang tercetak, atur password, lalu masuk di <http://localhost:3100>.

| Service | URL / port host | Keterangan |
| --- | --- | --- |
| Aplikasi | <http://localhost:3100> | Next.js dev server di dalam container |
| PostgreSQL | `localhost:55432` | user `lepkom`, database `lepkom_dms` |
| RustFS S3 API | `http://localhost:9000` | dipakai browser untuk presigned upload |
| RustFS Console | <http://localhost:9001> | kredensial dari `S3_ACCESS_KEY` / `S3_SECRET_KEY` |
| Gotenberg | `http://localhost:3101` | konversi dokumen ke PDF |
| Mailpit | <http://localhost:8025> | menangkap email undangan/reset; SMTP di port 1025 |

Port 3100/3101 dipakai agar tidak bertabrakan dengan dev server lain di port 3000/3001. Ubah di `docker-compose.yml`, `.env`, dan `APP_URL` bila perlu.

Untuk melihat log worker: `docker compose logs -f worker`. Untuk menghentikan: `docker compose down` (tambahkan `-v` untuk menghapus seluruh data lokal).

### Login cepat developer

Saat `NODE_ENV=development` dan `ENABLE_DEV_LOGIN=true`, halaman `/login` menampilkan tombol **Login cepat developer**. Halaman `/dev-login` berisi daftar user aktif; klik salah satu untuk langsung masuk tanpa password. Setelah logout, pengguna development diarahkan ke `/dev-login` (production tetap ke `/login`).

Fitur ini diblokir total saat `NODE_ENV=production`, walaupun flag diset `true`. Jangan aktifkan di production.

### Menjalankan tanpa Docker (opsional)

Jika PostgreSQL, RustFS/MinIO, Gotenberg, dan Mailpit tersedia di host, jalankan `bun install`, sesuaikan `.env`, lalu `bun run db:deploy && bun run dev` dan `bun run worker` di terminal terpisah.

## Perintah penting

| Perintah | Fungsi |
| --- | --- |
| `bun run typecheck` | TypeScript strict check |
| `bun run lint` | Oxlint + aturan desain shadcn + cek API deprecated |
| `bun run test` | Unit test Vitest |
| `bun run db:seed:e2e` | Seed akun uji E2E langsung ke database |
| `bun run test:e2e` | Playwright E2E: alur revisi modul lengkap di browser |
| `bun run build` | Build produksi |
| `bun run db:migrate` | Buat/terapkan migrasi Prisma di development |
| `bun run db:deploy` | Terapkan migrasi yang ada (dipakai di produksi) |
| `bun run db:bootstrap-admin` | Buat admin pertama / tautan aktivasi |
| `bun run worker` | Jalankan worker preview dokumen |
| `./scripts/backup.sh` | Backup database + bucket (butuh `.env.production`) |

## Alur kerja singkat

1. Staff membuat modul lalu mengimpor versi awal/arsip (tahun, ringkasan, file `.docx`/`.doc`/`.pdf`).
2. Staff memulai **merge request** (`!1`, branch `revisi/2026`) dari versi aktif, menambahkan anggota dan item pekerjaan (mis. Bab 1, Reviewer, Auditor).
3. Assignee mengunggah submission `.docx`/`.pdf`. Sistem menyimpan file immutable dan antrean preview PDF.
4. Staff reviewer (bukan pengunggah) menyetujui atau meminta revisi. Item yang disetujui terkunci; lead dapat membukanya kembali.
5. Setelah semua item wajib disetujui, lead mengunggah file final sebagai kandidat rilis lalu menekan **Merge & terbitkan vN**; commit hasil merge muncul di grafik dengan badge `!1 digabung`.
6. Versi baru menjadi aktif, versi lama tetap di riwayat. Staff dapat membuat link publik yang dapat dicabut.

## E2E test & akun demo

Dengan stack Docker berjalan, jalankan:

```bash
bun run test:e2e
```

Test Playwright akan membuat akun uji, membersihkan demo `E2E-*` sebelumnya, menjalankan alur lengkap (impor versi → workspace → submission → approval → publish → share publik), lalu **membiarkan data demo tersimpan** agar bisa dilihat di UI. URL hasil dan daftar akun dicetak di output.

Akun uji (password semua: `LepKomE2E123!`):

| Email | Role |
| --- | --- |
| `admin.e2e@lepkom.local` | ADMIN |
| `lead.e2e@lepkom.local` | STAFF — lead workspace |
| `reviewer.e2e@lepkom.local` | STAFF — reviewer |
| `asisten.e2e@lepkom.local` | ASSISTANT |

Untuk seed akun saja tanpa menjalankan test: `bun run db:seed:e2e`. Detail skenario dan troubleshooting ada di [docs/testing.md](./docs/testing.md).

## Struktur proyek

```
prisma/                  schema, migrasi, aturan unik parsial (satu aktif, satu workspace terbuka)
src/app/                 route App Router: (auth), dashboard, s, api
src/features/            komponen klien per fitur (auth, modules, workspaces, users, settings)
src/server/              domain service, auth, storage, email, audit, akses
src/lib/                 env, prisma client, api client, validation, label
src/components/          UI shadcn + layout + komponen bersama
src/worker/              worker konversi DOCX -> PDF
docs/                    deployment/operasi, form, tema
```

## Keamanan & batasan yang disengaja

- **Tidak ada auto-merge DOCX penuh.** Rilis pertama memakai upload file final manual + preview PDF; auto-assembly per bab dapat ditambahkan kemudian sebagai kandidat yang tetap diperiksa manusia.
- File asli tidak pernah diedit di dalam aplikasi dan tidak pernah ditimpa. Versi terbit tidak dapat diubah.
- Upload langsung ke object storage via presigned URL; tipe file dibatasi dan divalidasi (magic bytes + struktur OOXML untuk DOCX).
- Link publik hanya membuka versi terbit, bukan workspace draft. Token link disimpan sebagai hash dan tidak dapat ditampilkan ulang.
- Tidak ada pendaftaran publik. Akun nonaktif tidak dihapus agar jejak audit tetap utuh.
- `.env` dan `.env.production` tidak boleh di-commit.

## Produksi

Panduan lengkap ada di [docs/deployment.md](./docs/deployment.md): konfigurasi domain, `.env.production`, Caddy TLS, migrasi, bootstrap admin, backup/restore, dan upgrade.

## Dokumentasi lain

- [AGENTS.md](./AGENTS.md) — konvensi pengembangan dan arsitektur untuk kontributor/agen.
- [docs/forms.md](./docs/forms.md) — sistem form TanStack Form.
- [docs/themes.md](./docs/themes.md) — sistem tema.
- [docs/deployment.md](./docs/deployment.md) — deployment VPS dan operasi.
- [docs/testing.md](./docs/testing.md) — E2E Playwright, akun uji, dan data demo.
