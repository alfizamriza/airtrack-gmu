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
| 7 | Dashboard | Dashboard admin: sapaan, scan modem, 7 kartu statistik (total dan per status, tautan ke Data modem terfilter). Kerangka sales: beranda (jumlah modem dipegang), navigasi bawah, halaman Modem/Jual/Pelanggan masih placeholder (diisi di Tahap 2). |

## Tahap 2: selesai

Semua langkah sudah diuji pemilik proyek di browser dan HP, dan dinyatakan lolos.

| Langkah | Fitur | Isi |
| --- | --- | --- |
| 1 | Migrasi | `supabase/migrations/20261207000000_tahap2_distribusi.sql`: kolom `device_movements.photo_path`, policy sales tujuan transfer boleh membaca modemnya, fungsi `cancel_request`, `mark_damaged` dengan parameter foto. |
| 2 | F-11 | Serah terima di `/admin/distribusi`: pilih sales aktif, scan banyak SN (dicek per scan, harus Gudang), simpan lewat `handover_devices` dalam satu transaksi. |
| 3 | F-13, F-14 | Tab Retur (admin scan SN fisik, `receive_return`) dan tab Transfer (admin setujui/tolak, `respond_transfer`). Retur ditolak kalau modem sedang menunggu transfer. |
| 4 | F-15, batal jual | Detail modem: tandai rusak dengan alasan + foto, kartu penjualan (data pelanggan, foto lewat signed URL 10 menit, lokasi), batalkan penjualan dengan alasan. |
| 5 | F-12 s/d F-14 | `/sales/modem`: modem dipegang, ajukan transfer/retur, transfer masuk (terima/tolak), batalkan permintaan sendiri. |
| 6 | F-18 s/d F-22 | `/sales/jual`: wizard scan SN, data pelanggan, GPS dengan batas akurasi + peta Leaflet/OSM yang bisa digeser, dua foto terkompres yang langsung diunggah, `sell_device`. Draf di `localStorage`, kirim ulang tanpa foto ulang, pengukuran waktu per bagian. |
| 7 | Beranda, F-55 | Beranda sales: transfer masuk, modem dipegang, terjual bulan ini. `/sales/pelanggan`: daftar pelanggan sendiri (hanya baca) dengan pencarian. |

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

- Skema dasar ada di `supabase/schema.sql`. Perubahan sesudahnya hanya lewat file baru di `supabase/migrations/`, dijalankan manual oleh pemilik proyek di SQL Editor.
- `xlsx` dipasang dari CDN SheetJS (0.20.3), bukan dari npm.
- Tipe DB (`src/types/database.ts`) di-generate ulang dengan `supabase gen types --db-url` setiap skema berubah. Tulis ke file sementara dulu (`> database.tmp.ts && mv ...`), karena redirect langsung mengosongkan file kalau perintahnya gagal.
- **Perlu dicek:** isi `database.ts` saat ini adalah hasil generate Tahap 1 ditambah penyesuaian manual sesuai migrasi Tahap 2 (`photo_path`, `cancel_request`, `mark_damaged` 3 parameter). Generate ulang dari database untuk memastikan cocok.

### Distribusi dan penjualan (Tahap 2)

- Foto lapangan dikompres di HP (`browser-image-compression`, sekitar 300 KB, 1600 px) lalu diunggah dari browser ke bucket privat `field-photos/<user_id>/...` (`src/lib/photo.ts`). Server action memeriksa path diawali id user. Foto dibuka lewat signed URL 10 menit.
- Foto yang terunggah sebelum penjualan gagal disimpan tetap tertinggal di bucket (tidak dihapus otomatis).
- Error 23505 dari index `device_requests_one_pending` diubah jadi pesan "Modem ini masih punya permintaan yang menunggu" di server action.
- `receive_return` menandai semua permintaan menunggu sebagai diterima, termasuk transfer. Server action admin menolak retur untuk modem yang sedang menunggu transfer.
- Panel tab di `/admin/distribusi` tetap ter-mount (`keepMounted`). `SnScanner` mematikan kamera saat `disabled`, dan panel tersembunyi memberi `disabled` lewat `usePanelActive()`.
- Konstanta yang dibaca Server Component tidak boleh diekspor dari file `"use client"` (nilainya jadi client reference). Contoh: `DISTRIBUSI_TABS` di `_components/types.ts`.
- Draf form jual berisi data pribadi pelanggan. Dihapus setelah berhasil, lewat tombol Buang draf, atau kalau lebih dari 24 jam saat akan dilanjutkan.
- Peta memakai tile `tile.openstreetmap.org` (gratis, wajib atribusi, ada batas pemakaian wajar). Kalau pemakaian besar, pertimbangkan penyedia tile lain.

## Tertunda untuk Tahap 3 dan 4

- Waktu alur jual (target di bawah 3 menit) belum dilaporkan. Catat angka di layar sukses dari uji di HP.
- Tahap 3: impor laporan MyRepublic 32 kolom (F-24 s/d F-27), rekonsiliasi `sn_cpe` dan daftar pengecualian (F-28 s/d F-30), cek harian `pg_cron`.
- Tahap 4: peta pelanggan (F-31), dashboard dan laporan per sales/area + ekspor Excel (F-32 s/d F-35), follow-up dan tombol WhatsApp (F-36 s/d F-40), tiket keluhan (F-41 s/d F-47), penarikan modem sewa (F-48 s/d F-54), pindah pelanggan antar sales (F-57), mode offline/PWA untuk form jual (F-23).
- Admin: halaman Pelanggan (`/admin/pelanggan`) belum ada; data penjualan saat ini dilihat dari detail modem.
- Impor Excel stok berjalan berurutan (sekitar 0,1 detik per baris). Untuk 2000 baris bisa melewati batas durasi fungsi Vercel. Perlu dipecah per potongan atau dibuat RPC massal.
- Sebelum go-live: jalankan `supabase/cleanup-uji.sql`. Data uji Tahap 2 (penjualan, permintaan, modem rusak) yang tidak berasal dari batch `PO-UJI` perlu dibersihkan terpisah. Pastikan env produksi terpasang di Vercel.
