# Progres AirTrack GMU (MORA Air)

## Tahap 1: selesai

Semua langkah sudah diuji pemilik proyek di browser (laptop dan HP lewat tunnel) dan dinyatakan lolos.

| Langkah | Fitur | Isi |
| --- | --- | --- |
| 1 | Fondasi | Klien Supabase (`server`, `client`, `admin`), `src/proxy.ts` (cek sesi, akun nonaktif, wajib ganti password, peran), token desain MORA di `globals.css`, komponen shadcn (Base UI) disesuaikan dengan `docs/DESIGN.md`. |
| 2 | F-01 | Login dengan kode sales atau email, ganti password (`/akun/password`, RPC `mark_password_changed`), logout. |
| 3 | F-02 | Kelola sales dan admin: tambah, ubah, reset password, nonaktifkan (ditolak kalau masih memegang modem `dibawa`), aktifkan kembali. |
| 4 | F-03, F-04 | Master data: Area, ASM/BSM, Material, Paket (aktif/nonaktif), Pengaturan angka. |
| 5 | F-05 s/d F-10 | Stok masuk per batch PO, scanner SN lalu IMEI (kamera Code128/QR, input manual, scanner USB), bunyi dan getar, impor Excel (maks 2000 baris, pratinjau, file contoh), tutup batch. |
| 6 | F-16, F-17 | Data modem dengan filter (SN/IMEI, status, pemegang, batch) dan paginasi 25 baris. Detail modem per SN dengan riwayat perpindahan. Kode IMEI dialihkan ke URL SN. Tombol scan di header admin. |
| 7 | Dashboard | Dashboard admin: sapaan, scan modem, 7 kartu statistik (total dan per status, tautan ke Data modem terfilter). Kerangka sales: beranda (jumlah modem dipegang), navigasi bawah, halaman Modem/Jual/Pelanggan masih placeholder. |

## Catatan teknis

### Pola `io()` dan Suspense

Proyek memakai Next.js 16 dengan `cacheComponents` dan `partialPrefetching`. auth-js Supabase membaca `Date.now()`, yang memicu error "Blocking Route" saat prerender. Solusinya:

- `createClient()` di `src/lib/supabase/server.ts` memanggil `await io()` sebelum `cookies()`. Semua akses sesi dan data lewat fungsi ini atau lewat `requireProfile()` / `assertAdmin()` di `src/lib/auth.ts`.
- Komponen yang membaca sesi dibungkus `<Suspense>` dengan fallback skeleton yang tidak membaca jam.
- Client Component yang memakai `usePathname()` dan sejenisnya juga di dalam `<Suspense>`, dengan versi statis sebagai fallback.

Aturan lengkap ada di `CLAUDE.md` bagian "Pola komponen server yang membaca sesi".

### Pengujian

- Agen (Claude) tidak boleh membuat sesi uji lewat magic link, `generateLink`, `SUPABASE_SECRET_KEY`, atau cara lain yang melewati login biasa.
- Uji yang butuh login dilakukan pemilik proyek sendiri di browser.
- Agen cukup menjalankan `npm run lint`, `npm run build`, uji rute tanpa login, dan membaca `.next/dev/logs/next-development.log`.
- Panduan uji dari HP lewat cloudflared ada di `docs/UJI-HP.md`. Domain `*.trycloudflare.com` hanya diizinkan saat `next dev` (lihat `next.config.ts`).

### Data uji

- `supabase/cleanup-uji.sql` menghapus batch `PO-UJI` beserta modem dan riwayatnya dalam satu transaksi.
- Skrip berhenti tanpa menghapus apa pun kalau batch tidak ada, ada lebih dari satu, atau modemnya sudah dipakai di tabel lain.
- Jalankan manual sekali di Supabase SQL Editor sebelum go-live. Jangan dijalankan otomatis.

### Lain-lain

- Skema DB tidak diubah selama Tahap 1. Perubahan skema berikutnya ditulis sebagai file baru di `supabase/migrations/`.
- `xlsx` dipasang dari CDN SheetJS (0.20.3), bukan dari npm.
- Tipe DB (`src/types/database.ts`) di-generate ulang dengan `supabase gen types --db-url` setiap skema berubah.

## Tertunda untuk Tahap 2

- Serah terima modem ke sales (`handover_devices`), transfer antar sales, retur, tandai rusak.
- Halaman sales: Modem dipegang, Jual (GPS dan foto), Pelanggan, tugas follow-up di beranda.
- Impor laporan MyRepublic dan rekonsiliasi status `terjual` ke `aktif`.
- Peta penjualan, laporan F-32 s/d F-35, tiket, penarikan modem.
- Dashboard lengkap: grafik modem masuk vs keluar.
- Impor Excel berjalan berurutan (sekitar 0,1 detik per baris). Untuk 2000 baris bisa melewati batas durasi fungsi Vercel. Perlu dipecah per potongan atau dibuat RPC massal.
- Sebelum go-live: jalankan `supabase/cleanup-uji.sql`, pastikan env produksi terpasang di Vercel.
