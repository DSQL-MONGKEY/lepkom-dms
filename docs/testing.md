# Pengujian End-to-End (Playwright)

E2E menguji alur bisnis lengkap lewat browser nyata: impor versi, pembuatan workspace, penugasan, upload submission, approval, publish, hingga share publik.

## Prasyarat

- Stack development berjalan: `docker compose up -d` (app di <http://localhost:3100>).
- Browser Playwright terpasang sekali saja: `bunx playwright install chromium`.
- Port DB mengikuti `.env` (`localhost:55432` untuk Compose dev).

## Menjalankan

```bash
# 1) (Opsional) seed akun uji saja
bun run db:seed:e2e

# 2) Jalankan seluruh flow E2E
bun run test:e2e
```

`bun run test:e2e` otomatis:

1. Memeriksa aplikasi hidup di `E2E_BASE_URL` (default `http://localhost:3100`).
2. Menjalankan seeder akun E2E langsung ke PostgreSQL.
3. Menghapus **hanya** data demo lama yang kode modulnya diawali `E2E-`, lalu membuat satu modul demo baru.
4. Menjalankan alur lengkap dan **membiarkan datanya tersimpan** agar bisa dilihat di UI. URL modul/workspace/versi/share dicetak di akhir output test.

Modul asli (mis. `MK-GOLANG`), admin utama, dan user lain tidak disentuh oleh seeder maupun cleanup E2E.

## Akun uji (password sama untuk semua)

| Email | Nama | Role global | Kegunaan |
| --- | --- | --- | --- |
| `admin.e2e@lepkom.local` | Admin E2E | `ADMIN` | Membuat modul dan mengimpor versi arsip |
| `lead.e2e@lepkom.local` | Lead E2E | `STAFF` | Membuat workspace, menambah anggota/item, upload kandidat rilis, publish, share |
| `reviewer.e2e@lepkom.local` | Reviewer E2E | `STAFF` | Menyetujui submission (ditambahkan sebagai Reviewer workspace) |
| `asisten.e2e@lepkom.local` | Asisten E2E | `ASSISTANT` | Mengerjakan item dan mengunggah submission |

Password semua akun: **`LepKomE2E123!`**

Akun dibuat dengan `upsert` sehingga aman dijalankan berulang; password dan role dikembalikan ke nilai di atas dan status menjadi `ACTIVE`.

## Skenario yang diuji

File: `e2e/revision-flow.spec.ts` (satu test serial, ±40 detik).

1. **Admin** membuat modul unik `E2E-<runId>`, mengimpor arsip 2014 (`e2e/fixtures/modul-contoh.docx`), memastikan node grafik `v1` berlabel `AKTIF`, dan menunggu worker mengubah DOCX menjadi PDF (`Lihat PDF`).
2. **Lead** membuat merge request dari versi aktif, memastikan node `!1` berstatus `MR terbuka` muncul di grafik, menambahkan Asisten (Kontributor) dan Reviewer (Reviewer), lalu membuat item “Bab 1” untuk Asisten.
3. **Asisten** mengunggah submission `v1`; status menjadi menunggu review.
4. **Reviewer** menyetujui submission dengan catatan; item menjadi disetujui dan muncul sebagai commit `s1` di halaman MR.
5. **Lead** mengunggah file final sebagai kandidat rilis, menekan **Merge & terbitkan v2**, memastikan node `v2` berlabel `AKTIF` dan `!1 digabung`, lalu membuat link publik mode “selalu versi aktif”.
6. **Publik (tanpa login)** membuka link, melihat metadata versi 2, dan mendapat iframe preview PDF; tombol unduh tidak tersedia karena `allowDownload=false`.
7. **Asisten** membuka kembali workspace dan tetap dapat melihat jejak yang sudah diterbitkan (read-only).
8. **Lead** membuka **Jejak Audit**: halaman pertama berisi 10 baris, tombol **Berikutnya** memuat halaman 2 via cursor `after`, dan **Sebelumnya** kembali ke 10 baris teratas yang sama via cursor `before`.

## Melihat hasilnya

- Login sebagai salah satu akun di atas di <http://localhost:3100/login>.
- Buka modul dengan judul `Modul Demo E2E <runId>` di menu **Modul Kursus**.
- Atau buka URL yang dicetak di output test (modul, workspace, versi, share publik).
- Jalankan ulang test kapan saja untuk mengganti demo lama dengan yang baru.

## Artefak & troubleshooting

- Laporan HTML: `playwright-report/index.html` (buka dengan `bunx playwright show-report`).
- Trace/screenshot/video kegagalan: `test-results/` (keduanya di-gitignore).
- `E2E_BASE_URL` dapat diubah bila app tidak di port 3100.
- Jika browser belum ada: `bunx playwright install chromium`.
- Jika upload gagal di browser, pastikan `APP_URL` sama dengan origin yang dibuka dan bucket CORS sudah dibuat (aplikasi membuatnya otomatis saat upload pertama).
- Cleanup hanya menyentuh modul ber-kode `E2E-*`. Jangan memakai prefix itu untuk modul nyata.

## Unit test vs E2E

| Perintah | Cakupan | Butuh stack Docker |
| --- | --- | --- |
| `bun run test` | Unit test Vitest (auth, validasi) | Tidak |
| `bun run test:e2e` | Alur bisnis penuh lewat browser | Ya |

## Test dev login

`e2e/dev-login.spec.ts` memverifikasi alur khusus development: tombol **Login cepat developer** di `/login` → `/dev-login` → pilih user tanpa password → logout dari menu header → diarahkan kembali ke `/dev-login` → pilih user lain → masuk. Kedua test dijalankan oleh `bun run test:e2e`.
