# MORA Air — Panduan Desain

Panduan ini wajib diikuti untuk setiap halaman dan komponen baru. Kalau ada kebutuhan yang belum tercakup, ikuti pola yang paling mirip di sini dan tambahkan aturannya ke file ini.

## 1. Identitas

- Nama aplikasi: **MORA Air**
- Subjudul: **Tracking Modem MyRepublic Air · GMU**
- Pemilik: PT Global Mandiri USK
- Karakter visual: bersih, lembut, modern. Latar berwarna teal sangat muda, kartu putih bersudut sangat bulat, judul besar tebal, tombol pill.
- Bahasa antarmuka: Bahasa Indonesia. Tanggal DD/MM/YYYY, jam WIB.

## 2. Warna

Semua warna dipakai lewat token (CSS variables di `src/app/globals.css` dan kelas Tailwind turunannya). **Jangan menulis hex langsung di komponen.**

| Token | Nilai | Dipakai untuk |
| --- | --- | --- |
| `--primary` | `#258a84` | Warna merek, ikon aktif, link, fokus |
| `--primary-foreground` | `#ffffff` | Teks di atas primary |
| `--primary-strong` | `#1c6b66` | Tombol utama, hover primary, teks di atas tint |
| `--ink` | `#0f3a37` | Judul dan teks utama |
| `--muted-foreground` | `#4b6b68` | Teks sekunder, label |
| `--background` | `#f2f8f7` | Latar halaman |
| `--tint` | `#e3f1ef` | Section tinted, chip, item menu aktif |
| `--card` | `#ffffff` | Kartu, sidebar, navigasi bawah |
| `--border` | `rgb(37 138 132 / 0.10)` | Garis tipis kartu dan tabel |
| `--accent-mint` | `#9fd8d1` | Blob dekoratif, ilustrasi |
| `--accent-warm` | `#f4a261` | Sorotan kecil (maksimal satu per layar) |

Border input form memakai token `--input` (`rgb(37 138 132 / 0.24)`), sedikit lebih tegas dari `--border` supaya kolom isian tetap terlihat.

Warna status tersedia sebagai kelas token: `bg-success text-success-foreground`, `bg-warning text-warning-foreground`, `bg-danger text-danger-foreground`, `bg-neutral text-neutral-foreground`.

Warna status selalu semantik, **bukan teal**:

| Status | Latar | Teks |
| --- | --- | --- |
| Sukses / aktif / cocok | `#e7f6ec` | `#1e7a3d` |
| Peringatan / menunggu | `#fdf3e1` | `#9a5b00` |
| Bahaya / rusak / gagal | `#fdecec` | `#b42318` |
| Netral / info | `#eef2f2` | `#4b6b68` |

Pemetaan status modem ke badge:

| `devices.status` | Warna badge |
| --- | --- |
| gudang | Netral |
| dibawa | Tint primary (`--tint` + `--primary-strong`) |
| terjual | Peringatan (menunggu cocok) |
| aktif | Sukses |
| retur_pelanggan | Peringatan |
| rusak | Bahaya |

Pemetaan status pelanggan (`v_customer_status.map_status`, dari laporan MyRepublic terbaru) ke badge dan titik peta:

| `map_status` | Badge | Titik peta |
| --- | --- | --- |
| aktif | Sukses | `bg-success-foreground` |
| suspended | Peringatan | `bg-warning-foreground` |
| tidak_bayar | Peringatan | `bg-warning-foreground/55` |
| dismantle | Bahaya | `bg-danger-foreground` |
| menunggu | Netral | `bg-muted-foreground` |

Kontras teks minimal 4.5:1. Teks putih di atas `#258a84` dan `#1c6b66` sudah aman.

## 3. Tipografi

- Font: **Geist** (sans) untuk semua teks, **Geist Mono** untuk SN, IMEI, FAB No, dan kode.
- Hanya tiga ketebalan: 400 (teks), 500 (label, tombol), 600 (judul).
- Judul selalu `tracking-tight`, warna `--ink`.

| Peran | Desktop | HP | Kelas |
| --- | --- | --- | --- |
| Hero (hanya login) | 56 px | 32 px | `text-[32px] md:text-[56px] leading-[1.05] font-semibold tracking-tight` |
| Judul halaman | 30 px | 24 px | `text-2xl md:text-3xl font-semibold tracking-tight` |
| Judul kartu | 18 px | 18 px | `text-lg font-semibold tracking-tight` |
| Angka statistik | 44 px | 36 px | `text-4xl md:text-[44px] font-semibold tracking-tight tabular-nums` |
| Teks | 15 px | 16 px | `text-base md:text-[15px]` |
| Label kecil | 13 px | 13 px | `text-[13px] font-medium text-muted-foreground` |

Nomor SN, IMEI, dan angka di tabel memakai `tabular-nums`. SN dan IMEI juga memakai `font-mono`.

## 4. Bentuk dan jarak

- Radius: kartu `rounded-3xl` (24 px), input dan select `rounded-xl` (12 px), tombol, chip, dan badge `rounded-full`.
- Kartu: latar `--card`, `border border-border`, tanpa shadow atau `shadow-[0_1px_2px_rgb(15_58_55/0.04)]`. Tidak ada shadow tebal.
- Padding kartu: `p-5` di HP, `p-6` di desktop.
- Jarak antar kartu: `gap-4` di HP, `gap-6` di desktop.
- Lebar konten admin maksimal `max-w-7xl`. Form tunggal maksimal `max-w-md`.
- Kelipatan jarak 4 px. Jangan pakai nilai acak.

## 5. Komponen

### Tombol

| Varian | Tampilan | Kapan |
| --- | --- | --- |
| Utama | `rounded-full bg-primary-strong text-white h-11 px-5`, ikon `ArrowUpRight` di kanan | Satu aksi utama per layar: Masuk, Simpan, Scan modem |
| Sekunder | `rounded-full border border-border bg-card text-ink` | Batal, Kembali, aksi tambahan |
| Hantu | `rounded-full text-primary-strong hover:bg-tint` | Aksi di dalam tabel |
| Bahaya | `rounded-full bg-[status-bahaya] text-white` | Nonaktifkan, Tandai rusak, selalu dengan dialog konfirmasi |

Di HP, tombol aksi utama full-width dengan tinggi minimal 48 px.

### Chip dan badge
- Chip informasi: `rounded-full bg-tint text-primary-strong text-[13px] font-medium px-3 py-1`.
- Badge status: pill, memakai tabel warna status di bagian 2. Selalu sertakan teks, jangan hanya warna.

### Kartu statistik
Label kecil + ikon Lucide di atas, angka besar di bawah, keterangan satu baris di bawahnya. Contoh: "Di gudang" lalu "120" lalu "+12 minggu ini".

### Tabel
- Tetap rapat: tinggi baris 48 px, teks 14 px, header `text-[13px] text-muted-foreground font-medium`.
- Dibungkus kartu `rounded-3xl`. Gaya besar tidak dipakai di dalam tabel.
- Di HP, tabel diganti daftar kartu kecil.

### Form
- Label di atas input, teks bantuan di bawah, error merah di bawah input.
- Input tinggi 44 px (`h-11`), `rounded-xl`, fokus `ring-2 ring-primary/30 border-primary`.

### Scanner SN
- Area kamera `rounded-3xl` dengan bingkai bidik teal.
- Berhasil: kilat hijau singkat pada bingkai + bunyi pendek + getar 50 ms.
- Gagal: kilat merah + bunyi berbeda + getar 200 ms + pesan error di bawah bingkai.

### Navigasi
- Sidebar admin: latar putih, logo teks "MORA Air" di atas, item aktif berupa pill `bg-tint text-primary-strong`, ikon Lucide 20 px.
- Navigasi bawah sales: putih, 4–5 item, item aktif berupa ikon di dalam pill `bg-primary text-white`.

## 6. Dekorasi dan gambar

- Gambar produk: `public/images/mora-air-modem.png` (PNG transparan), selalu lewat `next/image`.
- Gambar modem **hanya** dipakai di tiga tempat: halaman login, kartu sambutan dashboard admin, dan kartu "Modem dipegang" di beranda sales.
- Lengkungan latar: maksimal dua SVG arc besar dengan stroke lebar, warna primary di opacity 6–8%, hanya di login dan header beranda.
- Blob di belakang gambar modem: bentuk organik `--accent-mint`.
- Kartu melayang di sekitar gambar (login saja) murni dekorasi: `aria-hidden="true"`, dan disembunyikan di HP.
- Tidak ada gradien warna-warni, glow, atau shadow tebal.

## 7. Pola halaman

### Login
Desktop dua kolom: kiri chip "PT Global Mandiri USK", judul hero, satu kalimat, lalu kartu form. Kanan gambar modem di atas blob mint dengan 2–3 kartu melayang. HP satu kolom: gambar kecil di atas, form di bawah.

### Admin
Latar `--background`. Header halaman berisi judul, deskripsi singkat, dan aksi utama di kanan. Konten di dalam kartu putih. Dashboard dibuka dengan kartu sambutan (teks + tombol "Scan modem" + gambar modem kecil), lalu baris kartu statistik.

### Sales (HP, lebar dasar 360 px)
Header tinted dengan sapaan "Halo, {nama}". Kartu besar "Modem dipegang". Daftar tugas hari ini sebagai kartu. Navigasi bawah tetap. Semua target sentuh minimal 44 × 44 px.

## 8. Ikon dan teks

- Ikon: Lucide saja, 16 px di dalam teks, 20 px di navigasi dan tombol.
- Kalimat singkat dan langsung. Tombol berupa kata kerja: "Simpan", "Scan modem", "Serahkan ke sales".
- Pesan error menjelaskan masalah dan langkah perbaikannya, contoh: "SN 3239… sudah terdaftar. Cek di Data Modem."

## 9. Aksesibilitas

- Fokus keyboard selalu terlihat (`ring`).
- Status tidak pernah hanya dibedakan lewat warna. Selalu ada teks.
- Gambar bermakna punya `alt`. Gambar dekoratif `alt=""` atau `aria-hidden`.
- Hormati `prefers-reduced-motion`: matikan animasi melayang dan kilat scanner.
