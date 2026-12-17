# AirTrack GMU · MORA Air

**Pelacakan modem MyRepublic Air per nomor seri (SN), dari gudang sampai pelanggan dan kembali ke kantor Mora.**

Aplikasi internal PT Global Mandiri USK (GMU) untuk mencatat setiap modem MyRepublic Air: kapan masuk gudang, dipegang sales siapa, dijual ke pelanggan mana, apakah pelanggannya masih bayar, sampai modem ditarik dan diserahkan kembali ke kantor MyRepublic (Mora) Banda Aceh.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth%20%2B%20Storage-3ecf8e?logo=supabase)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-38bdf8?logo=tailwindcss)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)

---

## Daftar isi

- [Sekilas](#sekilas)
- [Fitur](#fitur)
- [Alur status modem](#alur-status-modem)
- [Status pelanggan dari laporan MyRepublic](#status-pelanggan-dari-laporan-myrepublic)
- [Teknologi](#teknologi)
- [Struktur proyek](#struktur-proyek)
- [Menjalankan di komputer sendiri](#menjalankan-di-komputer-sendiri)
- [Database dan migrasi](#database-dan-migrasi)
- [Deploy](#deploy)
- [Aturan pengembangan](#aturan-pengembangan)
- [Dokumen lain](#dokumen-lain)

---

## Sekilas

| | |
| --- | --- |
| **Pengguna** | Admin (laptop) dan sales lapangan (HP Android, lebar layar mulai 360 px) |
| **Bahasa antarmuka** | Bahasa Indonesia |
| **Format** | Tanggal DD/MM/YYYY, zona waktu WIB, SN selalu huruf besar |
| **Kunci data** | Satu modem = satu SN. Semua perpindahan tercatat di riwayat modem |
| **Sumber kebenaran tagihan** | Laporan Excel MyRepublic (Payment Sales Report) yang diimpor admin tiap bulan |

---

## Fitur

### Untuk admin

| Menu | Yang bisa dilakukan |
| --- | --- |
| **Dashboard** | Stok saat ini per status, pengecualian terbuka, performa bulan berjalan, stok akhir bulan dari snapshot otomatis. |
| **Stok masuk (PO)** | Buat batch PO, scan SN lalu IMEI (kamera, scanner USB, atau ketik), impor Excel, tutup batch. |
| **Distribusi** | Serah terima banyak modem ke sales sekaligus, terima retur dari sales, setujui transfer antar sales, dan **Kembali ke Mora**: serah terima modem dari pelanggan atau rusak ke kantor Mora dengan tanggal, penerima, dan foto tanda terima. |
| **Data modem** | Cari SN/IMEI, filter status, pemegang, dan batch, urutkan kolom. Detail per SN dengan riwayat lengkap, kartu penjualan, tandai rusak, dan catat modem yang sudah ditarik tanpa lewat sales. |
| **Pelanggan & Peta** | Daftar pelanggan dengan status layanan, peta titik pelanggan (Leaflet/OpenStreetMap), lingkaran area untuk pelanggan tanpa GPS, lengkapi data pelanggan lama. |
| **Impor laporan** | Baca Excel MyRepublic di browser, pratinjau, simpan per potongan, cocokkan SN otomatis. File berisi beberapa sheet bulanan bisa diimpor sekaligus dengan **Impor semua sheet**. |
| **Rekonsiliasi** | Pengecualian hasil pencocokan (SN asing, belum diinput sales, sales beda, belum di laporan, sewa/beli beda). Pengecualian tertutup otomatis begitu impor berikutnya cocok. |
| **Keluhan** | Tiket dari sales atau langsung dari pelanggan, eskalasi, tukar unit modem. |
| **Penarikan** | Daftar modem yang harus ditarik, jadwalkan petugas, pantau hasil. |
| **Laporan** | Laporan performa harian/bulanan per area (bisa dibagikan lewat tautan), laporan per sales, ekspor Excel. |
| **Agen & Sales** | Rekrut agen, kelola akun sales dan admin, impor tim dari Excel. |
| **Master** | Area, pemetaan city laporan ke area, ASM/BSM, material, paket, pengaturan angka, template WhatsApp. |

Hampir semua tabel bisa diurutkan per kolom. Urutan disimpan di URL, jadi tautan yang dibagikan membuka urutan yang sama.

### Untuk sales (HP)

| Menu | Yang bisa dilakukan |
| --- | --- |
| **Beranda** | Ringkasan modem dipegang, transfer masuk, penjualan bulan ini. |
| **Modem** | Modem yang sedang dipegang, ajukan transfer atau retur. |
| **Jual** | Wizard penjualan: scan SN, data pelanggan, GPS dengan batas akurasi, dua foto yang dikompres otomatis. Draf tersimpan di HP dan bisa dikirim ulang saat sinyal kembali. |
| **Follow-up** | Tugas cek instalasi, sapa pelanggan, pengingat bayar, tawar perpanjangan, dan tugas tarik modem (cukup scan SN, lokasi GPS ikut tercatat). |
| **Pelanggan** | Pelanggan milik sendiri, peta, lengkapi data pelanggan lama. |
| **Keluhan & Agen** | Buat tiket keluhan pelanggan, daftarkan calon agen. |

### Untuk pelanggan (tanpa login)

| Halaman | Isi |
| --- | --- |
| `/lapor` | Pelanggan melapor keluhan sendiri dengan SN modemnya. Hanya pelanggan GMU yang diterima, nama ditampilkan tersamar, maksimal 3 laporan per 24 jam. |
| `/r/[token]` | Laporan performa yang dibagikan admin lewat tautan. |

---

## Alur status modem

```mermaid
flowchart LR
    PO([Stok masuk PO]) --> G[Gudang]
    G -->|Serah terima| D[Dibawa sales]
    D -->|Retur dari sales| G
    D -->|Transfer| D
    D -->|Jual| T[Terjual]
    T -->|Cocok di laporan MyRepublic| A[Aktif]
    T -->|Batal jual| D
    A -->|Ditarik / tukar unit| P[Perlu ke Mora]
    G -->|Tandai rusak| R[Rusak]
    D -->|Tandai rusak| R
    P -->|Tandai rusak| R
    P -->|Kembali ke Mora| M[(Sudah di Mora)]
    R -->|Kembali ke Mora| M
```

| Status | Kode database | Arti |
| --- | --- | --- |
| Gudang | `gudang` | Ada di gudang GMU, siap diserahkan ke sales. |
| Dibawa sales | `dibawa` | Dipegang sales, belum dijual. |
| Terjual | `terjual` | Sudah dijual, menunggu muncul di laporan MyRepublic. |
| Aktif | `aktif` | SN cocok dengan laporan MyRepublic. |
| Perlu ke Mora | `retur_pelanggan` | Sudah ditarik dari pelanggan, belum diantar ke kantor Mora. |
| Rusak | `rusak` | Tidak bisa dipakai. Ikut diserahkan ke Mora. |
| Sudah di Mora | `dikembalikan_mora` | Sudah diserahkan ke kantor Mora Banda Aceh. Status akhir, keluar dari stok GMU. |

Modem yang dikembalikan sales (belum pernah dijual) kembali ke **Gudang**. Modem yang pernah dipakai pelanggan selalu ke **Mora**.

---

## Status pelanggan dari laporan MyRepublic

Status layanan dibaca dari periode tagihan terbaru setiap pelanggan. Impor bulan lama tidak mengubah keadaan sekarang.

| Status di laporan | Tampil sebagai | Yang terjadi otomatis saat impor |
| --- | --- | --- |
| Active | **Aktif** | Penarikan yang belum dijadwalkan dibatalkan kalau pelanggan aktif lagi. |
| Suspended | **Suspended** | Sales mendapat pengingat bayar. Tidak pernah ditarik otomatis. |
| Proposed to Dismantle, Disconnected, Terminated | **Dismantle** | Modem sewa langsung masuk daftar penarikan dan sales mendapat tugas tawar perpanjangan. Modem beli hanya mendapat pengingat bayar. |
| Tidak ada di laporan bulan terbaru | **Tidak bayar** | Sales mendapat pengingat bayar. |
| SN belum cocok dengan laporan | **Menunggu cocok** | Muncul di Rekonsiliasi kalau lewat batas hari. |

Untuk data historis, centang **Buat pelanggan lama** saat impor: SN yang ada di stok tapi belum diinput sales dibuatkan pelanggan dari data laporan. Untuk impor bulanan rutin, biarkan tidak dicentang supaya penjualan yang lupa diinput sales tetap terlihat di Rekonsiliasi.

---

## Teknologi

| Lapisan | Pilihan |
| --- | --- |
| Framework | Next.js 16.5 (App Router, `cacheComponents`, `partialPrefetching`, Turbopack) |
| UI | React 19, Tailwind CSS 4, komponen shadcn di atas Base UI, ikon lucide-react, toast sonner |
| Data | Supabase: Postgres dengan RLS dan fungsi `security definer`, Auth, Storage bucket privat `field-photos` |
| Validasi | Zod 4, dipakai bersama di client dan server action |
| Peta | Leaflet + react-leaflet, tile OpenStreetMap |
| Scanner | html5-qrcode (kamera), input keyboard untuk scanner USB |
| Excel | SheetJS (`xlsx`) untuk impor dan ekspor |
| Foto | browser-image-compression, foto dikompres di HP sebelum diunggah |

---

## Struktur proyek

```
src/
├── app/
│   ├── admin/          # Halaman admin (dashboard, distribusi, modem, impor, ...)
│   ├── sales/          # Halaman sales untuk HP
│   ├── lapor/          # Form keluhan pelanggan (publik)
│   ├── r/[token]/      # Laporan performa yang dibagikan (publik)
│   ├── login/ akun/    # Login dan ganti password
│   └── globals.css     # Token desain (warna, radius, font)
├── components/         # Komponen bersama (ui/, form/, table/, customer/, report/, ...)
├── hooks/              # React hooks (use-server-form, use-live-mount, ...)
├── lib/
│   ├── supabase/       # Klien server, browser, dan admin (secret key, khusus server)
│   ├── validations/    # Skema Zod per fitur
│   ├── auth.ts         # getCurrentProfile, requireProfile, assertAdmin
│   ├── report-import.ts# Parser laporan Excel MyRepublic
│   └── ...
├── types/database.ts   # Tipe hasil generate dari Supabase
└── proxy.ts            # Cek sesi, akun nonaktif, wajib ganti password, peran
supabase/
├── schema.sql          # Skema dasar (jalankan sekali di project baru)
├── migrations/         # Perubahan berikutnya, dijalankan berurutan
└── *.sql               # Skrip sekali jalan (jangan dijalankan sembarangan)
docs/                   # Kebutuhan sistem, desain, progres, panduan uji
```

---

## Menjalankan di komputer sendiri

### Kebutuhan

- Node.js 20 atau lebih baru
- Project Supabase (gratis cukup untuk pengembangan)

### Langkah

1. **Pasang dependensi**

   ```bash
   npm install
   ```

2. **Siapkan database.** Ikuti [Database dan migrasi](#database-dan-migrasi) di bawah.

3. **Isi variabel lingkungan** di `.env.local` (jangan pernah di-commit):

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   SUPABASE_SECRET_KEY=<secret key>   # hanya dipakai di server
   ```

   `SUPABASE_SECRET_KEY` hanya boleh dibaca kode server (`src/lib/supabase/admin.ts`). Jangan pernah mengimpornya di komponen client.

4. **Jalankan server pengembangan**

   ```bash
   npm run dev
   ```

   Buka http://localhost:3000 lalu login dengan akun admin pertama.

### Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan dengan Turbopack |
| `npm run build` | Build produksi (sekaligus cek tipe) |
| `npm run start` | Jalankan hasil build |
| `npm run lint` | ESLint |

Format kode memakai Prettier tanpa titik koma, lebar 120:

```bash
npx prettier --no-semi --print-width 120 --trailing-comma es5 --write <file>
```

---

## Database dan migrasi

### Project baru

1. Supabase Dashboard › SQL Editor: jalankan seluruh isi `supabase/schema.sql` sekali.
2. Authentication › Sign In / Providers: **matikan** "Allow new users to sign up". Akun hanya dibuat admin lewat aplikasi.
3. Buat admin pertama sesuai petunjuk di bagian paling bawah `schema.sql`.
4. Jalankan semua file di `supabase/migrations/` **berurutan sesuai nama file**.
5. Opsional: aktifkan extension `pg_cron` dan jadwalkan cek harian (perintahnya ada di bagian bawah `schema.sql`). Tanpa ini, admin bisa menjalankan cek harian manual dari halaman Rekonsiliasi.
6. Generate tipe ke `src/types/database.ts`.

### Aturan migrasi

- Setiap perubahan database ditulis sebagai **file baru** di `supabase/migrations/` dengan awalan tanggal. File yang sudah dijalankan tidak diubah lagi.
- Setiap fungsi baru dicabut dari `public` dan `anon`. Kueri cek di akhir setiap migrasi harus hanya menampilkan `performance_report_shared(text)`.
- Penambahan nilai enum (`alter type ... add value`) ditaruh di luar `begin`/`commit`.
- Migrasi dijalankan pemilik proyek di Supabase SQL Editor, lalu tipe di-generate ulang.

### Skrip sekali jalan

File `.sql` di luar folder `migrations/` adalah skrip perbaikan data atau pembersihan (misalnya `cleanup-uji.sql`). Baca komentarnya dulu. Skrip ini hanya dijalankan pemilik proyek, pada waktu yang ditentukan.

---

## Deploy

Aplikasi berjalan di Vercel dan ter-deploy otomatis dari branch `main` di GitHub.

1. Isi tiga variabel lingkungan yang sama di Vercel (Project › Settings › Environment Variables).
2. Sebelum push fitur yang butuh migrasi, **jalankan migrasinya dulu** di database produksi.
3. Push ke `main`, lalu cek hasil deploy di Vercel.

---

## Aturan pengembangan

### Desain

Semua UI mengikuti [`docs/DESIGN.md`](docs/DESIGN.md). Warna selalu lewat token (`bg-success`, `text-ink`, `bg-tint`, dan seterusnya), tidak boleh menulis hex langsung di komponen. Warna status selalu semantik: hijau sukses, kuning peringatan, merah bahaya, abu netral.

### Komponen server yang membaca sesi

Proyek ini menyalakan `cacheComponents` dan `partialPrefetching`, jadi membaca jam atau sesi saat prerender memicu error "Blocking Route".

1. Akses data di server selalu lewat `createClient()` dari `src/lib/supabase/server.ts` atau helper di `src/lib/auth.ts`. Keduanya sudah memanggil `await io()`.
2. Komponen yang membaca sesi atau data dibungkus `<Suspense>` dengan fallback skeleton. Judul halaman tetap di luar.
3. Jangan `await` sesi di level atas layout.
4. Jam (`Date.now()`, `new Date()`, `todayWib()`) hanya dibaca setelah `createClient()` atau `await io()`. Fallback, `loading.tsx`, dan `error.tsx` tidak membaca jam.
5. Client Component yang memakai `usePathname()`, `useSearchParams()`, atau `useParams()` juga dibungkus `<Suspense>`.
6. Teks yang bergantung pada jam perangkat (sapaan, "3 menit lalu") dibuat di Client Component kecil.

### Keamanan dan data

- Semua tabel memakai RLS. Penulisan data penting lewat fungsi database `security definer` yang memeriksa peran.
- Foto disimpan di bucket privat dan ditampilkan lewat signed URL 10 menit.
- Folder `samples/` berisi data pelanggan asli: di-ignore git, jangan di-commit dan jangan disalin ke tempat lain.

### Pengujian

- Agen dan kontributor cukup menjalankan `npm run lint`, `npm run build`, uji rute tanpa login (halaman admin/sales harus mengarah ke `/login`, `/lapor` harus 200), dan membaca log `.next/dev/logs/next-development.log`.
- Uji yang butuh login dilakukan pemilik proyek di browser. Jangan membuat sesi uji lewat magic link, `generateLink`, atau secret key.
- Panduan uji di HP ada di [`docs/UJI-HP.md`](docs/UJI-HP.md).

---

## Dokumen lain

| Dokumen | Isi |
| --- | --- |
| [`docs/Dokumen Kebutuhan Sistem Tracking Modem MyRepublic Air — GMU.md`](<docs/Dokumen Kebutuhan Sistem Tracking Modem MyRepublic Air — GMU.md>) | Kebutuhan sistem lengkap (F-01 dan seterusnya) |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Sistem desain: warna, tipografi, komponen |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Progres per tahap dan catatan teknis |
| [`docs/UJI-HP.md`](docs/UJI-HP.md) | Panduan uji scanner dan stok masuk |
| [`AGENTS.md`](AGENTS.md), [`CLAUDE.md`](CLAUDE.md) | Aturan untuk agen AI yang bekerja di repo ini |

---

<sub>Dibuat untuk PT Global Mandiri USK · Mitra MyRepublic Air</sub>
