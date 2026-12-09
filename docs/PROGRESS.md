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

## Tahap 3: selesai

Semua langkah sudah diuji pemilik proyek di browser dan dinyatakan lolos.

| Langkah | Fitur | Isi |
| --- | --- | --- |
| 1 | Migrasi | `supabase/migrations/20261208000000_tahap3_rekonsiliasi.sql`: `log_movement` dan `add_recon_issue` tidak bisa dipanggil langsung lewat RPC, fungsi `resolve_recon_issue`. |
| 2 | F-24, F-25 | Parser laporan MyRepublic 32 kolom (`src/lib/report-import.ts`): nama kolom dinormalkan, tanggal teks atau serial Excel, angka panjang jadi teks utuh, nominal "Rp 127.650", bulan dalam teks atau angka. |
| 3 | F-26, F-27 | `/admin/impor`: baca file di browser, pratinjau (baru, diperbarui, bermasalah, tagihan ditimpa), simpan per 500 baris (`subscriptions` per FAB, `monthly_billings` per FAB + bulan), `reconcile_import`, hasil per jenis pengecualian, riwayat impor. |
| 4 | F-28 s/d F-30 | `/admin/rekonsiliasi`: filter terbuka/selesai dan per jenis, data penjualan dan laporan berdampingan, selesaikan dengan catatan atau terapkan perbaikan (Sales beda: cocokkan; Sewa/beli beda: ikuti laporan). Badge jumlah terbuka di menu. |
| 5 | Laporan performa | Migrasi `20261209000000_tahap3_laporan_performa.sql`. Form jual: Langsung / Lewat agen. `/admin/laporan/performa`: kartu ringkasan, performa per area (urutan `areas.sort_order`) dan per sales (bisa diurutkan), atur hari kerja dan target, Unduh PDF (cetak A4 landscape), link publik `/r/<token>` yang bisa dicabut. Baris "Kode tanpa akun" dengan tombol Buat akun. |
| 6 | Cek harian | Tombol "Jalankan cek sekarang" di Rekonsiliasi (`daily_checks`) dengan peringatan bahwa cek juga membuat daftar penarikan modem sewa. Belum ada jadwal `pg_cron`. |
| 7 | Tampilan terkait | Detail modem: cara penjualan, data laporan (FAB, status order, tanggal aktivasi, sales di laporan) dan tagihan bulan terakhir. Dashboard: kartu "Pengecualian terbuka". |

## Tahap 4: selesai

Semua langkah sudah diuji pemilik proyek di browser dan HP, dan dinyatakan lolos.

| Langkah | Fitur | Isi |
| --- | --- | --- |
| 1 | Migrasi | `20261210000000_tahap4_followup_penarikan.sql`: template WA dan setelan baru, policy petugas penarikan, `record_followup` (mau perpanjang), `mark_followup_contact`, `confirm_pickup` / `fail_pickup`, `swap_device`, `daily_checks` (WIB, masa tunggu), view `v_customer_status`, jadwal `pg_cron` 00:00 WIB. |
| 2 | F-55 s/d F-57 | `/admin/pelanggan` (filter sales/area/ASM, detail, pindah pelanggan ke sales lain dengan riwayat) dan `/sales/pelanggan/[id]` (telepon, peta, tagihan terakhir, riwayat follow-up/keluhan/penarikan). |
| 3 | F-36 s/d F-40 | `/sales/followup`: tugas hari ini dan mendatang, tombol WhatsApp (template dari Master, nomor `62…`) dan telepon yang mencatat kontak, catat hasil (rating, mau perpanjang, jadwal berikutnya). Kartu tugas di beranda. Menu bawah sales: Beranda, Modem, Jual, Follow-up, Pelanggan. |
| 4 | F-41 s/d F-47 | Keluhan: form sales (lampu CPE, speedtest, Web GUI, 4 foto; screenshot speedtest wajib untuk "Lambat"), `/admin/keluhan` (filter, baris terlambat, centang banyak lalu Salin eskalasi), detail tiket dengan template eskalasi, ubah status, konfirmasi, tukar unit. Badge tiket baru di menu. Migrasi `20261211000000_tahap4_keluhan_eskalasi.sql`: kolom eskalasi, SN huruf besar di semua jalur (`normalize_sn` + trigger), `reconcile_import` Rent/Buy. |
| 5 | F-48 s/d F-54 | `/admin/penarikan`: filter status, status tawar perpanjangan, jadwalkan petugas (sales aktif mana pun), batalkan, buka lagi, penarikan manual dari detail pelanggan (catatan "Dibuat manual oleh …"). Petugas: tab Penarikan di Follow-up (scan SN, foto wajib, GPS opsional, tandai gagal) dan kartu di beranda. Cek fisik modem retur di detail modem (`inspect_returned_device`). |
| 6 | F-31 | `/admin/peta` (filter area/sales/bulan pasang/status/keluhan terbuka) dan tab Peta di `/sales/pelanggan`. Titik berwarna per status, tanda keluhan terbuka, popup ke detail pelanggan. |
| 7 | F-32 s/d F-35 | Dashboard: stok saat ini, stok per area (rincian per sales dan SN), arus per periode, stok akhir bulan dari snapshot, umur stok. `/admin/laporan/sales`: per sales (kelompok area/ASM), umur stok, ekspor Excel (Per sales, Stok per area, Umur stok). Menu "Laporan" dengan tab Performa \| Per sales. Migrasi `20261212000000_tahap4_stock_snapshots.sql` (tabel `stock_snapshots`, `take_stock_snapshot`, `pg_cron`) dan `20261213000000_tahap4_warehouse_area.sql` (setting `warehouse_area_id`). |
| 8 | F-23 | Penjualan tanpa sinyal disimpan di IndexedDB (data + foto) dan dikirim otomatis saat online (`src/lib/offline-sales.ts`, `OfflineSync` di layout sales), daftar "Tersimpan di HP" di menu Jual. Manifest dan ikon supaya bisa dipasang di layar utama. Tanpa service worker. |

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
- `database.ts` sudah di-generate ulang dari database setelah semua migrasi Tahap 4 (tidak ada lagi bagian yang ditulis manual). Format dengan `npx prettier --no-semi --trailing-comma es5 --write src/types/database.ts` dan hapus BOM kalau ada.

### Distribusi dan penjualan (Tahap 2)

- Foto lapangan dikompres di HP (`browser-image-compression`, sekitar 300 KB, 1600 px) lalu diunggah dari browser ke bucket privat `field-photos/<user_id>/...` (`src/lib/photo.ts`). Server action memeriksa path diawali id user. Foto dibuka lewat signed URL 10 menit.
- Foto yang terunggah sebelum penjualan gagal disimpan tetap tertinggal di bucket (tidak dihapus otomatis).
- Error 23505 dari index `device_requests_one_pending` diubah jadi pesan "Modem ini masih punya permintaan yang menunggu" di server action.
- `receive_return` menandai semua permintaan menunggu sebagai diterima, termasuk transfer. Server action admin menolak retur untuk modem yang sedang menunggu transfer.
- Panel tab di `/admin/distribusi` tetap ter-mount (`keepMounted`). `SnScanner` mematikan kamera saat `disabled`, dan panel tersembunyi memberi `disabled` lewat `usePanelActive()`.
- Konstanta yang dibaca Server Component tidak boleh diekspor dari file `"use client"` (nilainya jadi client reference). Contoh: `DISTRIBUSI_TABS` di `_components/types.ts`.
- Draf form jual berisi data pribadi pelanggan. Dihapus setelah berhasil, lewat tombol Buang draf, atau kalau lebih dari 24 jam saat akan dilanjutkan.
- Peta memakai tile `tile.openstreetmap.org` (gratis, wajib atribusi, ada batas pemakaian wajar). Kalau pemakaian besar, pertimbangkan penyedia tile lain.

### Rekonsiliasi dan laporan (Tahap 3)

- Hak akses fungsi: migrasi `20261209000000` mencabut EXECUTE dari `anon`/`public` untuk semua fungsi di `public`, lalu memberi `authenticated` secara eksplisit. Satu-satunya fungsi untuk tamu adalah `performance_report_shared`. Default privilege per schema tidak mencabut default global PostgreSQL (EXECUTE ke PUBLIC), jadi **setiap fungsi baru wajib di-revoke eksplisit**, dan tabel baru wajib `revoke all ... from anon`. Jalankan query cek di akhir migrasi tersebut setelah setiap migrasi.
- Rute `/r/` dikecualikan lewat matcher di `src/proxy.ts`, bukan lewat `PUBLIC_PATHS` (yang mengalihkan user yang sudah login ke beranda).
- Laporan performa: pencapaian = `subscriptions.activation_date` di bulan itu; pemilik dari `sales_agent_code`; ACT/AGEN dari `field_sales` aktif dengan FAB sama (tidak ada = ACT dan dihitung "belum diinput sales"); hari kerja yang lewat = Senin–Jumat sampai hari ini (WIB), maksimal hari kerja yang diatur; stock tim = posisi saat ini, bukan per periode.
- `reconcile_import` belum menangani kasus tukar modem (SN berbeda pada FAB yang sama), dan ikut membuat follow-up `reminder_bayar` (data Tahap 4).
- `sales_beda` hanya muncul kalau SN ada di stok dan dijual sales lain; SN yang tidak ada di stok menjadi `sn_asing`.
- File contoh laporan ada di `samples/` (berisi data pelanggan, diabaikan git).

### Follow-up, keluhan, penarikan, laporan (Tahap 4)

- Jadwal `pg_cron` (UTC): `airtrack-daily-checks` `0 17 * * *` (00:00 WIB) dan `airtrack-stock-snapshot` `5 17 * * *` (00:05 WIB). `take_stock_snapshot()` hanya bekerja pada tanggal 1 WIB dan mengisi bulan sebelumnya; bulan yang lewat tidak diisi mundur.
- Supabase membatasi satu respons PostgREST 1000 baris. Data yang bisa lebih banyak (peta, laporan per sales, stok per area) diambil per halaman lewat `fetchAll` di `src/lib/report-range.ts`.
- Batas bulan untuk kolom `timestamptz` dihitung di WIB (`periodBounds`). Membaca jam di Server Component lewat helper (`daysAgoIso`, `daysSince`, `ticketAgeDays`) setelah `createClient()`, karena lint `react-hooks/purity` menolak `Date.now()` langsung.
- "Terjual (input sales)" = `field_sales.sold_at`, berbeda dengan "Tercapai" di Laporan Performa (tanggal aktivasi MyRepublic). Aktif/Suspended per sales mengikuti keadaan saat ini (`v_customer_status.map_status`).
- Stok per area: dibawa sales dikelompokkan per `profiles.area_id` pemegang; stok gudang dihitung di area `warehouse_area_id` (diatur di Master).
- Eskalasi keluhan: SN dari modem yang terpasang (`field_sales.device_id`), CID dan MSISDN dari `subscriptions` atau "-".
- Penarikan manual tidak membuat follow-up tawar perpanjangan. Catatan penarikan disambung (" · "), tidak ditimpa.
- Antrean offline disimpan per akun di IndexedDB `mora-offline`. Keluar akun tidak menghapusnya; menghapus data browser akan menghapusnya. `sellDevice` menganggap kiriman ulang berhasil kalau modem sudah terjual oleh sales yang sama ke pelanggan dengan nama dan nomor HP yang sama. Scan SN tetap butuh sinyal.
- `/manifest.webmanifest`, `/icon/*`, dan `/apple-icon` dikecualikan dari cek login lewat matcher `src/proxy.ts` (browser mengambil manifest tanpa cookie). Warna ikon dari konstanta di `src/lib/roles.ts`.
- Parser laporan: sel bertipe tanggal Excel selalu ditukar hari dan bulan; teks dibaca `d/m/yy`. Tanggal beda bulan hanya peringatan untuk `activation_date`; baris tanpa FAB dilewati; semua sheet dibaca dan sheet dipilih otomatis sesuai bulan.

## Tertunda

- Waktu alur jual (target di bawah 3 menit) belum dilaporkan. Catat angka di layar sukses dari uji di HP.
- Impor Excel stok berjalan berurutan (sekitar 0,1 detik per baris). Untuk 2000 baris bisa melewati batas durasi fungsi Vercel. Perlu dipecah per potongan atau dibuat RPC massal.
- PWA penuh (service worker, halaman jual bisa dibuka dari nol saat offline) ditunda.
- Sebelum go-live: jalankan `supabase/cleanup-uji.sql`. Data uji Tahap 2–4 (penjualan, permintaan, modem rusak, tiket, follow-up, penarikan) yang tidak berasal dari batch `PO-UJI` perlu dibersihkan terpisah. Pastikan env produksi terpasang di Vercel.
