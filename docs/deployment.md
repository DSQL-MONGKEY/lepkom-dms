# Deployment & Operasi — VPS LepKom

Target utama: satu VPS dengan Docker Compose, Caddy sebagai reverse proxy TLS, dan seluruh data tersimpan di VPS tersebut. Tidak ada port database/object storage yang dibuka langsung ke publik.

## Topologi

```
Internet
  ├─ https://dms.example.com   → Caddy → app:3000
  └─ https://files.example.com → Caddy → rustfs:9000 (hanya S3 API presigned)
Internal Docker network:
  app (Next standalone) ── worker (DOCX→PDF) ── gotenberg:3000
        │                         │
        ├─ db:5432 (PostgreSQL)   └─ rustfs:9000
        └─ rustfs:9000
```

- `app` dan `worker` memakai image yang sama-sama dibangun dari `Dockerfile` (target `runner` dan `worker`).
- `migrate` menjalankan `prisma migrate deploy` sekali sebelum app/worker start.
- Console RustFS dimatikan di produksi (`RUSTFS_CONSOLE_ENABLE=false`).
- Mailpit tidak ada di produksi; isi `SMTP_*` dengan SMTP sungguhan.

## Prasyarat

- VPS Linux (disarankan ≥ 2 vCPU, 4 GB RAM, 40 GB disk; Gotenberg + LibreOffice membutuhkan memori).
- Docker Engine + Docker Compose plugin.
- Dua record DNS A/AAAA mengarah ke IP VPS: `DOMAIN` (aplikasi) dan `S3_PUBLIC_DOMAIN` (S3 API). Caddy akan mengurus sertifikat TLS otomatis.
- Port 80 dan 443 terbuka di firewall. Port lain tidak perlu dibuka.
- Akses SSH dan tempat penyimpanan offsite terenkripsi untuk backup.

## Konfigurasi pertama

```bash
git clone <repo> /opt/lepkom-dms && cd /opt/lepkom-dms
cp .env.production.example .env.production
chmod 600 .env.production
```

Isi minimal di `.env.production`:

1. `DOMAIN`, `S3_PUBLIC_DOMAIN`, `APP_URL` (https), `S3_PUBLIC_ENDPOINT` (https).
2. `POSTGRES_PASSWORD` dan `DATABASE_URL` dengan password yang sama. Gunakan password URL-safe atau URL-encode karakter khusus.
3. `JWT_SECRET` dari `openssl rand -base64 48`.
4. `S3_ACCESS_KEY`, `S3_SECRET_KEY` (secret minimal 8 karakter; gunakan nilai acak panjang).
5. `SMTP_*` dan `MAIL_FROM` agar undangan/reset password terkirim.
6. Opsional: `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` untuk bootstrap admin.

Jalankan:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl -fsS https://dms.example.com/api/health
```

### Admin pertama

Tanpa password default. Perintah berikut membuat admin (bila belum ada) dan mencetak tautan undangan sekali pakai:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec worker \
  ./node_modules/.bin/tsx scripts/bootstrap-admin.ts
```

Buka tautan dari output (mengarah ke `APP_URL/invite/<token>`), atur password, lalu login. Tautan berlaku `INVITE_TTL_HOURS` (default 72 jam). Bila `BOOTSTRAP_ADMIN_PASSWORD` diset saat bootstrap dan user belum ada, admin aktif langsung dibuat (tidak disarankan menyimpan password di environment dalam jangka panjang).

## Deploy pembaruan

```bash
./scripts/backup.sh
git pull
docker compose --env-file .env.production -f docker-compose.prod.yml build app worker
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

- Service `migrate` berjalan otomatis sebelum app/worker baru menerima trafik.
- Jangan mengubah migrasi yang sudah diterapkan di produksi; buat migrasi baru.
- Setelah deploy, cek `docker compose ... logs app --tail 100` dan `curl /api/health`.

## Backup

`./scripts/backup.sh` melakukan:

1. `pg_dump -Fc` ke `backups/db-<timestamp>.dump`.
2. Sinkronisasi bucket RustFS ke `backups/rustfs/latest` memakai `rustfs/rc` (service `backup`, profile `tools`).

Jalankan harian via cron/systemd timer, lalu **salin folder `backups/` ke lokasi offsite terenkripsi** (VPS lain/object storage dengan retensi). Backup di disk yang sama bukan backup bencana.

Contoh cron (sesuaikan path):

```cron
15 2 * * * cd /opt/lepkom-dms && ./scripts/backup.sh >> /var/log/lepkom-backup.log 2>&1
45 2 * * * rclone sync /opt/lepkom-dms/backups remote:lepkom-dms-backups --fast-list
```

Catatan: `POSTGRES_USER`/`POSTGRES_DB` dan kredensial S3 dibaca script dari `.env.production`. Backup berisi data sensitif; lindungi izin file (`chmod 700 backups`) dan enkripsi sebelum dikirim offsite.

## Restore

### Database

Hentikan app/worker agar tidak ada penulisan, lalu restore:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml stop app worker
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T db \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner \
  < backups/db-<timestamp>.dump
docker compose --env-file .env.production -f docker-compose.prod.yml start app worker
```

Jika `pg_restore` membaca dari host, gunakan redirect input seperti di atas; bila dijalankan di shell container, mount file backup terlebih dahulu. Uji restore secara berkala di lingkungan terpisah.

### Bucket RustFS

1. Siapkan bucket kosong (atau pakai bucket yang sama saat app/worker berhenti).
2. Tambahkan service sementara atau jalankan container `rustfs/rc` di network Compose dengan volume `backups/` dan kredensial dari `.env.production`.
3. Contoh perintah di dalam container (setelah `rc alias set local http://rustfs:9000 "$S3_ACCESS_KEY" "$S3_SECRET_KEY"`):
   `rc mirror --overwrite /backups/rustfs/latest local/$S3_BUCKET`.
4. Jalankan app/worker, lalu uji preview dan download satu dokumen lama.

Urutan restore yang disarankan: database dulu, lalu bucket, baru app/worker dinyalakan. Setelah restore, semua token share lama tetap valid selama hash-nya ada di database.

## Operasi rutin

| Kebutuhan | Perintah |
| --- | --- |
| Status service | `docker compose --env-file .env.production -f docker-compose.prod.yml ps` |
| Log app | `docker compose --env-file .env.production -f docker-compose.prod.yml logs -f app` |
| Log worker | `docker compose --env-file .env.production -f docker-compose.prod.yml logs -f worker` |
| Health | `curl -fsS https://dms.example.com/api/health` |
| Restart app | `docker compose --env-file .env.production -f docker-compose.prod.yml restart app` |
| Ukuran volume | `docker system df -v` |

Tanda worker bermasalah: `previewStatus` stuck di `PENDING`/`PROCESSING`, atau log worker berisi error Gotenberg. Worker mereset job `PROCESSING` menjadi `PENDING` saat start. File dengan status `FAILED` dapat di-retry dari UI atau endpoint retry preview.

## Keamanan produksi

- `.env.production` hanya dapat dibaca user deploy (`chmod 600`), tidak pernah masuk git.
- Ganti semua kredensial contoh; jangan pakai password database sama dengan contoh.
- Jangan publikasikan port PostgreSQL (5432), RustFS (9000/9001), atau Gotenberg (3000) ke host. Compose produksi hanya membuka 80/443.
- Caddy mengurus TLS; jangan menonaktifkan HTTPS. Cookie refresh memakai flag `Secure` saat `NODE_ENV=production`.
- Batasi akses SSH, aktifkan firewall, dan update image secara berkala (terutama Gotenberg/LibreOffice dan Caddy).
- RustFS single-node adalah satu titik kegagalan; backup offsite dan uji restore adalah kewajiban.
- Optional Sentry: set `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ORG`, `NEXT_PUBLIC_SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, dan `NEXT_PUBLIC_SENTRY_DISABLED=false` saat build (argumen build `NEXT_PUBLIC_SENTRY_DISABLED`).

## Batasan versi saat ini

- Preview DOCX memakai LibreOffice di Gotenberg; font khusus LepKom sebaiknya ditambahkan ke image converter kustom agar layout PDF mendekati Word.
- Satu worker diasumsikan untuk antrean preview (klaim job memakai update bersyarat). Untuk volume tinggi, tambahkan penguncian/klaim yang lebih kuat sebelum menaikkan replika worker.
- Auto-assembly/merge DOCX per bab belum termasuk rilis ini; file final diunggah manusia setelah semua item wajib disetujui.
