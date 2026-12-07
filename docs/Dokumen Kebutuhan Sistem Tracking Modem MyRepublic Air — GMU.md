# Dokumen Kebutuhan Sistem Tracking Modem MyRepublic Air — GMU

Dec 7, 2026 · @Alfi

## 1. Pendahuluan

Sistem ini adalah web khusus sales PT Global Mandiri USK (GMU) untuk melacak setiap modem MyRepublic Air dari gudang sampai terpasang di pelanggan. Setiap modem dilacak per serial number (SN), lengkap dengan titik koordinat pelanggan.

### 1.1 Latar belakang

Saat ini data modem tersebar di tiga sumber: daftar stok gudang (SN, IMEI), daftar PO, dan laporan order MyRepublic. Ketiganya belum terhubung. Akibatnya, sulit menjawab pertanyaan seperti: modem SN tertentu ada di siapa, berapa modem yang keluar bulan ini, dan pelanggan mana yang statusnya Suspended.

### 1.2 Tujuan

- Mencatat modem masuk dari PO dengan scan SN.
- Mencatat modem yang dibawa sales, dipindah antar sales, dan dikembalikan ke gudang.
- Sales mencatat penjualan langsung di lapangan: scan SN, data pelanggan, GPS, dan foto.
- Admin mencocokkan penjualan dengan laporan MyRepublic secara otomatis lewat `sn_cpe`.
- Admin memantau peta lokasi pelanggan, jumlah modem masuk dan keluar, serta penjualan per sales dan per area.
- Sales melakukan follow-up pembayaran dan sapa pelanggan.

### 1.3 Ruang lingkup

| Termasuk | Tidak termasuk |
| --- | --- |
| Stok modem per SN, PO, perpindahan modem | Proses pembayaran (tetap lewat MyRepublic) |
| Input penjualan sales + GPS + foto | Aktivasi layanan di sistem MyRepublic |
| Impor laporan order MyRepublic (Excel) | Integrasi API langsung ke MyRepublic |
| Peta, dashboard, laporan | Aplikasi mobile native (cukup web di browser HP) |
| Follow-up bayar dan sapa pelanggan | Penghitungan komisi sales (bisa ditambah nanti) |

### 1.4 Istilah

| Istilah | Arti |
| --- | --- |
| SN / `sn_cpe` | Serial number modem, kunci utama pelacakan |
| CPE | Customer Premises Equipment, yaitu modem di rumah pelanggan (ZTE MC8501) |
| FAB No | Nomor order di laporan MyRepublic |
| ASM / BSM | Area Sales Manager / mitra penjualan (BSM = PT Global Mandiri USK) |
| Sales agent code | Kode sales di MyRepublic, contoh `7000128` |
| Rekonsiliasi | Pencocokan data input sales dengan laporan MyRepublic |

## 2. Pengguna, akun login, dan hak akses

Ada dua peran: **Admin** dan **Sales**. Tidak ada pendaftaran mandiri. Semua akun dibuat oleh Admin, sehingga hanya orang GMU yang bisa masuk.

### 2.1 Peran

| Peran | Siapa | Perangkat utama |
| --- | --- | --- |
| Admin | Staf kantor GMU (gudang dan administrasi) | Laptop / PC |
| Sales | Sales lapangan GMU, terbagi per area (contoh: Kota Banda Aceh, Kabupaten Bireuen) | HP Android, lewat browser |

Admin pertama (super admin) dibuat langsung di dashboard Supabase. Setelah itu, admin lain dan semua sales dibuat dari dalam aplikasi.

### 2.2 Cara login

- Login memakai **kode sales atau email + password**. Sales cukup mengetik kode sales MyRepublic-nya (contoh `7000128`), jadi tidak perlu mengingat email.
- Di belakang layar, sistem mencari email yang terhubung dengan kode sales itu, lalu login lewat Supabase Auth (email + password).
- Pada login pertama, sales wajib mengganti password awal yang diberikan admin.
- Sesi login tetap aktif di HP sampai sales logout, supaya tidak perlu login ulang setiap kali di lapangan.
- Setelah login, Admin diarahkan ke `/admin/dashboard` dan Sales ke `/sales/beranda`. Halaman milik peran lain tidak bisa dibuka.

### 2.3 Pengelolaan akun oleh Admin

| Aksi | Keterangan |
| --- | --- |
| Tambah sales | Isi nama, kode sales MyRepublic, area, ASM, nomor HP, email (boleh email buatan, contoh `7000128@gmu.local`), dan password awal |
| Ubah data sales | Ganti area, ASM, nomor HP |
| Reset password | Admin membuat password sementara, lalu sales wajib menggantinya saat login |
| Nonaktifkan akun | Sales yang keluar dinonaktifkan, tidak dihapus. Riwayat modem dan penjualannya tetap tersimpan. Jika masih memegang modem, sistem meminta modem dipindah atau diretur dulu |
| Tambah admin | Hanya admin yang bisa membuat admin lain |

### 2.4 Matriks hak akses

| Fitur | Admin | Sales |
| --- | --- | --- |
| Kelola akun sales dan area | Ya | Tidak |
| Input PO dan scan modem masuk | Ya | Tidak |
| Serah terima modem ke sales | Ya | Tidak |
| Transfer modem ke sales lain | Ya | Ya, hanya modem miliknya (penerima wajib konfirmasi) |
| Retur modem ke gudang | Ya, terima retur | Ya, ajukan retur |
| Lihat stok modem | Semua | Hanya yang dipegangnya |
| Input penjualan + GPS + foto | Bisa, atas nama sales | Ya |
| Edit penjualan | Ya | Hanya miliknya, maksimal 24 jam setelah input |
| Lihat pelanggan | Semua, filter per sales/area/ASM | Hanya pelanggan yang dipasangnya |
| Pindahkan pelanggan ke sales lain | Ya | Tidak |
| Impor laporan MyRepublic | Ya | Tidak |
| Rekonsiliasi | Ya | Tidak (hanya melihat status cocok/beda miliknya) |
| Buat tiket keluhan | Ya | Ya, untuk pelanggannya |
| Ubah status tiket | Ya | Hanya lewat hasil follow-up (sudah bisa / belum bisa) |
| Kelola penarikan modem sewa | Ya, jadwalkan dan tugaskan | Follow-up perpanjangan, konfirmasi penarikan yang ditugaskan |
| Peta lokasi pelanggan | Semua titik | Hanya pelanggannya |
| Dashboard dan laporan | Semua sales, semua area | Ringkasan miliknya |
| Follow-up pelanggan | Semua | Hanya pelanggannya |

Hak akses ini dijaga di dua lapis: halaman (middleware Next.js) dan database (Row Level Security Supabase). Jadi walaupun sales mengakses API secara langsung, data milik sales lain tetap tidak bisa dibaca.

## 3. Kebutuhan fungsional

Kebutuhan dikelompokkan dalam 11 modul. Kode **F-xx** dipakai sebagai acuan saat pengembangan dan pengujian.

### 3.1 Modul akun dan master data

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-01 | Login dengan kode sales atau email + password, logout, ganti password | Semua |
| F-02 | Kelola akun sales: tambah, ubah, reset password, nonaktifkan | Admin |
| F-03 | Kelola area (kab/kota) dan ASM/BSM | Admin |
| F-04 | Kelola master material (contoh: 100002650 - CPE ZTE MC8501) dan paket (contoh: Rent Air100 Hemat) | Admin |

### 3.2 Modul stok masuk (PO)

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-05 | Buat batch PO: nomor PO, tanggal terima, jumlah yang diharapkan | Admin |
| F-06 | Scan SN satu per satu ke batch PO dengan kamera HP atau scanner barcode. IMEI diisi atau discan | Admin |
| F-07 | Validasi saat scan: SN tidak boleh dobel, IMEI harus 15 digit dan lolos cek Luhn. Bunyi/getar beda untuk berhasil dan gagal | Sistem |
| F-08 | Impor daftar SN dan IMEI dari Excel sebagai alternatif scan | Admin |
| F-09 | Ringkasan batch: diharapkan vs sudah discan, selisih ditandai | Sistem |
| F-10 | Modem yang berhasil discan berstatus **gudang** | Sistem |

### 3.3 Modul distribusi modem

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-11 | Serah terima: pilih sales, scan beberapa SN sekaligus, simpan. Status jadi **dibawa**, pemegang = sales | Admin |
| F-12 | Sales melihat daftar modem yang sedang dipegangnya | Sales |
| F-13 | Transfer modem ke sales lain. Status tetap dibawa sampai penerima menekan konfirmasi | Admin, Sales |
| F-14 | Retur ke gudang: sales mengajukan, admin scan SN saat barang diterima. Status kembali **gudang** | Admin, Sales |
| F-15 | Tandai modem **rusak** dengan alasan dan foto | Admin |
| F-16 | Cari modem dengan scan atau ketik SN, lalu tampilkan status, pemegang, dan riwayat lengkap | Semua (sales hanya miliknya) |
| F-17 | Setiap perubahan status tersimpan di riwayat perpindahan: siapa, kapan, dari siapa ke siapa, lokasi | Sistem |

### 3.4 Modul penjualan lapangan

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-18 | Scan SN modem yang dijual. Hanya modem dengan status dibawa dan dipegang sales tersebut yang bisa dijual | Sales |
| F-19 | Isi data pelanggan: nama lengkap, nomor HP/WA, 4 digit terakhir NIK, alamat lengkap, desa/kecamatan, area, paket | Sales |
| F-20 | Ambil titik GPS otomatis beserta akurasinya. Jika akurasi lebih dari 50 m, sistem meminta ambil ulang. Titik bisa digeser manual di peta, dan tetap tercatat bahwa titik diubah manual | Sales |
| F-21 | Foto wajib: rumah pelanggan dan modem terpasang (label SN terlihat). Foto dikompres di HP sebelum diunggah | Sales |
| F-22 | Simpan penjualan. Status modem jadi **terjual**, `match_status` = menunggu | Sistem |
| F-23 | Jika sinyal hilang, form tersimpan sementara di HP dan dikirim otomatis saat online | Sistem |

### 3.5 Modul impor laporan MyRepublic

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-24 | Unggah file Excel laporan order dengan 32 kolom sesuai format MyRepublic (FAB No. sampai msisdn) | Admin |
| F-25 | Pratinjau sebelum simpan: jumlah baris, baris baru, baris yang diperbarui, baris bermasalah | Sistem |
| F-26 | Simpan data tetap ke tabel langganan (upsert berdasarkan FAB No) dan data bulanan ke tabel tagihan (upsert berdasarkan FAB No + bulan) | Sistem |
| F-27 | Simpan riwayat impor: nama file, bulan, jumlah baris, jumlah cocok, pengimpor | Sistem |

### 3.6 Modul rekonsiliasi

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-28 | Setelah impor, cocokkan `sn_cpe` laporan dengan SN modem. Jika cocok, `match_status` = cocok dan status modem jadi **aktif** | Sistem |
| F-29 | Daftar pengecualian: SN asing, kode sales beda dengan pemegang modem, terjual lebih dari 7 hari tapi belum muncul di laporan | Admin |
| F-30 | Admin menyelesaikan pengecualian dengan catatan. Contoh: tukar unit, salah input, modem pindah sales | Admin |

### 3.7 Modul peta, dashboard, dan laporan

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-31 | Peta titik pelanggan dengan warna sesuai status (aktif, suspended, menunggu cocok). Filter: area, sales, bulan, status. Klik titik untuk melihat detail pelanggan, foto, dan SN | Admin, Sales (miliknya) |
| F-32 | Kartu ringkasan: modem masuk, di gudang, dibawa sales, terjual, aktif, retur, rusak, untuk periode yang dipilih | Admin |
| F-33 | Tabel per sales: modem dipegang, terjual, aktif, suspended. Bisa dikelompokkan per area dan per ASM | Admin |
| F-34 | Peringatan umur stok: modem dibawa lebih dari 7 hari tanpa terjual | Admin |
| F-35 | Ekspor tabel ke Excel | Admin |

### 3.8 Modul follow-up pelanggan

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-36 | Jadwal otomatis setelah terjual: H+1 cek instalasi, H+7 sapa pelanggan | Sistem |
| F-37 | Pelanggan dengan `service_status` Suspended atau `invoice_status` belum PAID dari impor terbaru otomatis masuk daftar tugas follow-up | Sistem |
| F-38 | Tombol WhatsApp dengan template pesan (sapa, pengingat bayar). Klik tombol langsung membuat catatan follow-up | Sales |
| F-39 | Catat hasil: respon atau tidak, kendala, rating 1–5, catatan, tanggal follow-up berikutnya | Sales |
| F-40 | Riwayat follow-up per pelanggan | Admin, Sales |

### 3.9 Modul keluhan dan gangguan

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-41 | Buat tiket keluhan untuk pelanggan: pilih pelanggan atau scan SN, kategori (WiFi tidak konek, sinyal lemah, lambat, modem rusak/mati, lainnya), deskripsi, foto opsional | Admin, Sales (pelanggannya) |
| F-42 | Status tiket: **baru** → **ditangani** → **menunggu konfirmasi** → **selesai**. Tiket bisa dibuka lagi kalau pelanggan bilang belum bisa | Admin |
| F-43 | Saat tiket masuk status menunggu konfirmasi, sistem membuat tugas follow-up untuk sales pemilik pelanggan: "tanya WiFi sudah bisa" | Sistem |
| F-44 | Hasil follow-up: sudah bisa (tiket selesai) atau belum bisa (tiket kembali ditangani) | Sales, Admin |
| F-45 | Jika modem rusak dan perlu diganti, tiket terhubung ke proses tukar unit (modem lama jadi retur\_pelanggan, modem baru dijual ke pelanggan yang sama) | Admin |
| F-46 | Daftar tiket dengan filter status, kategori, area, sales, dan lama terbuka. Tiket terbuka lebih dari 3 hari ditandai merah | Admin |
| F-47 | Riwayat tiket tampil di detail pelanggan dan detail modem | Admin, Sales (miliknya) |

### 3.10 Modul sewa, beli, dan penarikan modem

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-48 | Setiap penjualan punya jenis kepemilikan modem: **sewa** atau **beli**. Diisi sales saat input penjualan, lalu dicek dengan kolom `CPE Status` saat impor (contoh: Rent CPE = sewa) | Sales, Sistem |
| F-49 | Modem **beli** menjadi milik pelanggan. Modem tidak pernah ditarik dan tidak dihitung sebagai aset GMU | Sistem |
| F-50 | Modem **sewa** yang tidak diperpanjang otomatis masuk daftar **perlu ditarik**. Pemicu: `service_status` Suspended/Terminated dan tagihan tidak PAID lebih dari batas hari yang diatur admin (default 30 hari) | Sistem |
| F-51 | Sebelum ditarik, sales follow-up dulu untuk menawarkan perpanjangan. Jika pelanggan bayar, penarikan dibatalkan | Sales |
| F-52 | Admin menugaskan penarikan ke sales atau petugas, lengkap dengan jadwal dan alamat + titik peta pelanggan | Admin |
| F-53 | Petugas scan SN saat mengambil modem, foto, lalu konfirmasi. Status modem jadi **retur\_pelanggan**, lalu dicek admin: layak (kembali gudang) atau rusak | Sales, Admin |
| F-54 | Daftar penarikan dengan status: perlu ditarik, dijadwalkan, ditarik, batal (pelanggan perpanjang), gagal (modem tidak ditemukan) | Admin |

### 3.11 Pelanggan per sales

| Kode | Kebutuhan | Peran |
| --- | --- | --- |
| F-55 | Pelanggan otomatis tercatat sebagai milik sales yang memasang. Contoh: sales A memasang modem, maka pelanggan tersebut tampil di daftar pelanggan sales A | Sistem |
| F-56 | Sales hanya melihat pelanggan, tiket, follow-up, dan penarikan miliknya sendiri | Sales |
| F-57 | Admin melihat semua pelanggan dan bisa memfilter per sales, per area, atau per ASM. Admin bisa memindahkan pelanggan ke sales lain (misalnya sales keluar), dan pemindahan itu tercatat di riwayat | Admin |

## 4. Kebutuhan non-fungsional

| Kode | Aspek | Kebutuhan |
| --- | --- | --- |
| NF-01 | Perangkat | Berjalan di Chrome Android (HP sales) dan Chrome/Edge desktop (admin). Tampilan sales dirancang mobile-first |
| NF-02 | HTTPS | Wajib HTTPS, karena kamera (scan SN) dan GPS di browser hanya jalan lewat HTTPS. Deploy di Vercel sudah HTTPS otomatis |
| NF-03 | Kecepatan | Hasil scan SN muncul dalam waktu kurang dari 2 detik. Halaman sales tetap ringan di jaringan 3G/4G |
| NF-04 | Offline | Form penjualan tetap bisa diisi saat sinyal hilang dan dikirim otomatis saat online (PWA + penyimpanan lokal) |
| NF-05 | Keamanan akses | Row Level Security di semua tabel. Service role key hanya dipakai di server, tidak pernah dikirim ke browser |
| NF-06 | Data pribadi | NIK cukup 4 digit terakhir. Foto disimpan di bucket privat dan dibuka lewat signed URL yang kedaluwarsa. Nomor HP pelanggan hanya terlihat oleh admin dan sales pemiliknya |
| NF-07 | Jejak audit | Perubahan status modem dan data penjualan tidak bisa dihapus permanen. Setiap perubahan mencatat pelaku dan waktu |
| NF-08 | Integritas data | SN dan IMEI unik di level database (unique constraint), bukan hanya validasi di form |
| NF-09 | Ukuran foto | Foto dikompres sampai sekitar 300 KB sebelum upload, supaya hemat kuota sales dan penyimpanan Supabase |
| NF-10 | Cadangan | Backup database harian (fitur Supabase) dan ekspor Excel bulanan oleh admin |
| NF-11 | Bahasa | Antarmuka dalam Bahasa Indonesia. Tanggal dalam format DD/MM/YYYY, zona waktu WIB |

## 5. Aturan bisnis dan siklus status modem

Setiap modem selalu punya tepat satu status dan paling banyak satu pemegang. Status hanya bisa berubah lewat aksi yang tercantum di bawah, dan setiap perubahan dicatat di `device_movements`.

```mermaid
stateDiagram-v2
    [*] --> gudang : Scan masuk PO
    gudang --> dibawa : Serah terima ke sales
    dibawa --> dibawa : Transfer ke sales lain
    dibawa --> gudang : Retur diterima admin
    dibawa --> terjual : Sales input penjualan
    terjual --> aktif : Cocok di laporan MyRepublic
    terjual --> dibawa : Penjualan dibatalkan
    aktif --> retur_pelanggan : Sewa tidak diperpanjang / tukar unit
    retur_pelanggan --> gudang : Dicek, masih layak
    gudang --> rusak : Ditandai rusak
    dibawa --> rusak : Ditandai rusak
    retur_pelanggan --> rusak : Dicek, tidak layak
    rusak --> [*]
```

### 5.1 Tabel transisi status

| Dari | Ke | Aksi | Oleh | Syarat |
| --- | --- | --- | --- | --- |
| (baru) | gudang | Scan masuk PO | Admin | SN belum pernah terdaftar, IMEI valid |
| gudang | dibawa | Serah terima | Admin | Sales penerima aktif |
| dibawa | dibawa | Transfer | Admin / Sales pemegang | Penerima konfirmasi, pemegang berganti |
| dibawa | gudang | Retur | Sales ajukan, admin terima | Admin scan SN fisik saat barang diterima |
| dibawa | terjual | Input penjualan | Sales pemegang | Data pelanggan, GPS, dan 2 foto lengkap |
| terjual | dibawa | Batal jual | Admin | Alasan wajib diisi |
| terjual | aktif | Rekonsiliasi | Sistem | `sn_cpe` di laporan = SN modem |
| aktif | retur\_pelanggan | Tarik modem | Admin | Alasan: berhenti langganan atau tukar unit |
| retur\_pelanggan | gudang / rusak | Pemeriksaan | Admin | Hasil cek fisik |
| gudang / dibawa | rusak | Tandai rusak | Admin | Alasan + foto |

### 5.2 Aturan lain

1. **Kunci pencocokan** antara data sales dan laporan MyRepublic adalah `sn_cpe`. Jika SN di laporan berbeda dengan SN yang diinput sales, data ditandai `beda` dan tidak dicocokkan otomatis.
2. **Pemilik penjualan** adalah sales yang memegang modem saat penjualan diinput. Jika `sales_agent_code` di laporan berbeda, data ditandai untuk dicek admin.
3. **Batas waktu cocok**: penjualan yang belum muncul di laporan setelah 7 hari masuk daftar pengecualian.
4. **Tukar unit (swap)**: modem lama jadi retur\_pelanggan, modem baru menjalani alur penjualan biasa dengan pelanggan yang sama. Riwayat keduanya tetap terhubung ke FAB No yang sama.
5. **Tagihan bulanan** hanya dibaca dari laporan MyRepublic. Sistem tidak menghitung atau mengubah status bayar sendiri.
6. **Nilai uang**: `invoice_amount` = `revenue_before_tax` + PPN 11% (contoh 115.000 + 12.650 = 127.650). Keduanya disimpan persis seperti di laporan, tidak dihitung ulang.
7. **Data tidak dihapus**: modem, penjualan, dan akun hanya bisa dinonaktifkan atau dibatalkan, tidak dihapus permanen.

### 5.3 Sewa, beli, dan penarikan

| Jenis | Pemilik modem | Jika berhenti bayar | Dihitung sebagai stok GMU |
| --- | --- | --- | --- |
| Sewa (contoh paket Rent Air100 Hemat, `CPE Status` = Rent CPE) | GMU / MyRepublic | Ditawari perpanjangan, lalu modem ditarik | Ya, sampai ditarik dan dicek |
| Beli | Pelanggan | Tidak ditarik, layanan saja yang berhenti | Tidak, keluar dari stok saat terjual |

1. Modem sewa masuk daftar **perlu ditarik** jika `service_status` Suspended/Terminated dan tagihan belum PAID melewati batas hari (default 30 hari, bisa diubah admin).
2. Penarikan selalu didahului satu kali follow-up penawaran perpanjangan.
3. Jika jenis yang diinput sales berbeda dengan `CPE Status` di laporan, data masuk daftar rekonsiliasi.

### 5.4 Keluhan

1. Satu pelanggan boleh punya beberapa tiket, tetapi hanya satu tiket terbuka per kategori.
2. Tiket baru dinyatakan **selesai** setelah pelanggan mengonfirmasi WiFi sudah bisa lewat follow-up. Perbaikan di sisi teknis saja belum cukup.
3. Pelanggan yang punya tiket terbuka tidak boleh dimasukkan ke daftar penarikan sebelum tiketnya selesai. Bisa jadi pelanggan berhenti bayar karena WiFi-nya bermasalah.

## 6. Use case diagram

Admin mengendalikan stok, akun, impor, dan rekonsiliasi. Sales bekerja di lapangan: memegang modem, menjual, dan follow-up. Sistem menjalankan pencocokan dan penjadwalan secara otomatis.

```mermaid
flowchart LR
    A((Admin))
    S((Sales))
    SYS((Sistem))

    subgraph WEB[Web Tracking Modem GMU]
        UC1([Login dan ganti password])
        UC2([Kelola akun sales, area, ASM])
        UC3([Input PO dan scan modem masuk])
        UC4([Serah terima modem ke sales])
        UC5([Terima retur dan tandai rusak])
        UC6([Lihat modem yang dipegang])
        UC7([Transfer modem ke sales lain])
        UC8([Ajukan retur])
        UC9([Input penjualan: scan SN, pelanggan, GPS, foto])
        UC10([Impor laporan MyRepublic])
        UC11([Rekonsiliasi SN])
        UC12([Lihat peta pelanggan])
        UC13([Dashboard dan laporan])
        UC14([Follow-up bayar dan sapa pelanggan])
        UC15([Buat jadwal follow-up otomatis])
        UC16([Kelola tiket keluhan WiFi])
        UC17([Penarikan modem sewa])
    end

    A --- UC1
    A --- UC2
    A --- UC3
    A --- UC4
    A --- UC5
    A --- UC7
    A --- UC10
    A --- UC11
    A --- UC12
    A --- UC13
    A --- UC14

    S --- UC1
    S --- UC6
    S --- UC7
    S --- UC8
    S --- UC9
    S --- UC12
    S --- UC14

    SYS --- UC11
    SYS --- UC15
    A --- UC16
    S --- UC16
    A --- UC17
    S --- UC17
    SYS --- UC17
```

| Use case | Aktor | Kebutuhan terkait |
| --- | --- | --- |
| Login dan ganti password | Admin, Sales | F-01 |
| Kelola akun sales, area, ASM | Admin | F-02 – F-04 |
| Input PO dan scan modem masuk | Admin | F-05 – F-10 |
| Serah terima, transfer, retur, rusak | Admin, Sales | F-11 – F-17 |
| Input penjualan | Sales | F-18 – F-23 |
| Impor laporan MyRepublic | Admin | F-24 – F-27 |
| Rekonsiliasi SN | Sistem, Admin | F-28 – F-30 |
| Peta, dashboard, laporan | Admin, Sales | F-31 – F-35 |
| Follow-up pelanggan | Sales, Admin, Sistem | F-36 – F-40 |
| Kelola tiket keluhan WiFi | Admin, Sales | F-41 – F-47 |
| Penarikan modem sewa | Admin, Sales, Sistem | F-48 – F-54 |
| Pelanggan per sales | Admin, Sales | F-55 – F-57 |

## 7. Activity diagram

Delapan alur utama digambarkan di bawah. Alur penjualan lapangan (7.4) dan rekonsiliasi (7.5) adalah inti sistem, karena di situlah data sales bertemu dengan laporan MyRepublic.

### 7.1 Login

```mermaid
flowchart TD
    A([Mulai]) --> B[Buka halaman login]
    B --> C[Isi kode sales atau email + password]
    C --> D{Input berupa kode sales?}
    D -- Ya --> E[Cari email dari kode sales]
    D -- Tidak --> F[Pakai email]
    E --> G[Login ke Supabase Auth]
    F --> G
    G --> H{Berhasil dan akun aktif?}
    H -- Tidak --> I[Tampilkan pesan gagal] --> C
    H -- Ya --> J{Login pertama?}
    J -- Ya --> K[Wajib ganti password] --> L
    J -- Tidak --> L{Peran?}
    L -- Admin --> M[Dashboard admin]
    L -- Sales --> N[Beranda sales]
    M --> O([Selesai])
    N --> O
```

### 7.2 Stok masuk dari PO

```mermaid
flowchart TD
    A([PO modem tiba di gudang]) --> B[Admin buat batch PO: nomor, tanggal, jumlah]
    B --> C[Scan SN dan IMEI]
    C --> D{SN belum terdaftar dan IMEI valid?}
    D -- Tidak --> E[Bunyi gagal, tampilkan alasan] --> C
    D -- Ya --> F[Simpan modem, status gudang, catat movement masuk]
    F --> G{Masih ada modem?}
    G -- Ya --> C
    G -- Tidak --> H{Jumlah discan = jumlah PO?}
    H -- Tidak --> I[Tandai selisih untuk dicek]
    H -- Ya --> J[Tutup batch PO]
    I --> J
    J --> K([Selesai])
```

### 7.3 Serah terima, transfer, dan retur

```mermaid
flowchart TD
    subgraph ADMIN[Admin]
        A1[Pilih sales penerima] --> A2[Scan SN modem yang dibawa]
        A2 --> A3[Simpan: status dibawa, pemegang = sales]
        R3[Terima barang fisik, scan SN] --> R4[Status gudang, pemegang kosong]
    end
    subgraph SALES[Sales]
        S1[Lihat modem yang dipegang] --> S2{Modem tidak laku?}
        S2 -- Tetap dipegang --> S1
        S2 -- Pindah ke sales lain --> T1[Pilih sales tujuan, scan SN]
        S2 -- Kembalikan --> R1[Ajukan retur]
    end
    subgraph TUJUAN[Sales tujuan]
        T2{Konfirmasi terima?}
        T2 -- Ya --> T3[Pemegang berganti, catat movement transfer]
        T2 -- Tolak --> T4[Modem tetap di sales asal]
    end
    A3 --> S1
    T1 --> T2
    R1 --> R3
```

### 7.4 Penjualan lapangan oleh sales

```mermaid
flowchart TD
    A([Sales di rumah pelanggan]) --> B[Buka menu Jual, scan SN modem]
    B --> C{Modem berstatus dibawa dan dipegang sales ini?}
    C -- Tidak --> D[Tolak: tampilkan status dan pemegang modem] --> B
    C -- Ya --> E[Isi data pelanggan: nama, HP, 4 digit NIK, alamat, desa, paket]
    E --> F[Ambil GPS otomatis]
    F --> G{Akurasi 50 m atau kurang?}
    G -- Tidak --> H[Minta ambil ulang atau geser titik di peta] --> F
    G -- Ya --> I[Foto rumah dan foto modem terpasang]
    I --> J{Ada sinyal internet?}
    J -- Tidak --> K[Simpan di HP, kirim otomatis saat online] --> L
    J -- Ya --> L[Kirim ke server]
    L --> M[Status modem terjual, match_status menunggu]
    M --> N[Buat jadwal follow-up H+1 dan H+7]
    N --> O([Selesai])
```

### 7.5 Impor laporan dan rekonsiliasi

```mermaid
flowchart TD
    A([Admin unggah Excel laporan MyRepublic]) --> B{32 kolom sesuai format?}
    B -- Tidak --> C[Tampilkan kolom yang hilang atau salah] --> A
    B -- Ya --> D[Pratinjau: baris baru, diperbarui, bermasalah]
    D --> E{Admin setuju simpan?}
    E -- Tidak --> A
    E -- Ya --> F[Upsert langganan per FAB No dan tagihan per FAB No + bulan]
    F --> G[Ambil tiap sn_cpe dari laporan]
    G --> H{SN ada di data modem?}
    H -- Tidak --> I[Pengecualian: SN asing]
    H -- Ya --> J{Ada penjualan sales untuk SN ini?}
    J -- Tidak --> K[Pengecualian: belum diinput sales]
    J -- Ya --> L{sales_agent_code = kode pemegang modem?}
    L -- Tidak --> M[match_status beda, pengecualian: sales tidak sesuai]
    L -- Ya --> N[match_status cocok, status modem aktif]
    N --> O{Suspended atau belum PAID?}
    O -- Ya --> P[Masuk daftar follow-up]
    O -- Tidak --> Q([Selesai])
    P --> Q
    I --> R[Admin selesaikan dengan catatan]
    K --> R
    M --> R
    R --> Q
```

Selain saat impor, pengecekan harian otomatis menandai penjualan yang sudah lebih dari 7 hari tetapi belum muncul di laporan.

### 7.6 Follow-up bayar dan sapa pelanggan

```mermaid
flowchart TD
    A([Tugas follow-up muncul di beranda sales]) --> B[Buka detail pelanggan]
    B --> C[Tekan tombol WhatsApp atau telepon]
    C --> D[Sistem membuat catatan follow-up]
    D --> E{Pelanggan merespon?}
    E -- Tidak --> F[Jadwalkan ulang besok] --> Z([Selesai])
    E -- Ya --> G[Catat kendala, rating 1-5, janji bayar]
    G --> H{Ada kendala jaringan atau perangkat?}
    H -- Ya --> I[Tandai keluhan untuk admin]
    H -- Tidak --> J{Perlu follow-up lagi?}
    I --> J
    J -- Ya --> K[Isi tanggal follow-up berikutnya] --> Z
    J -- Tidak --> L[Tugas selesai] --> Z
```

Status lunas tidak diubah oleh sales. Status itu ikut diperbarui saat admin mengimpor laporan bulan berikutnya.

### 7.7 Keluhan WiFi bermasalah

```mermaid
flowchart TD
    A([Pelanggan lapor WiFi bermasalah]) --> B[Admin atau sales buat tiket: pelanggan, kategori, deskripsi]
    B --> C[Status baru, tampil di daftar tiket admin]
    C --> D[Admin tangani: cek jaringan, eskalasi ke MyRepublic, atau kirim petugas]
    D --> E{Perlu ganti modem?}
    E -- Ya --> F[Proses tukar unit: modem lama retur_pelanggan, modem baru dijual ke pelanggan yang sama] --> G
    E -- Tidak --> G[Status menunggu konfirmasi]
    G --> H[Sistem buat tugas follow-up untuk sales pemilik pelanggan]
    H --> I[Sales hubungi pelanggan: WiFi sudah bisa?]
    I --> J{Sudah bisa?}
    J -- Belum --> K[Tiket kembali ditangani, catat keterangan] --> D
    J -- Sudah --> L[Tiket selesai, catat rating]
    L --> M([Selesai])
```

### 7.8 Modem sewa tidak diperpanjang

```mermaid
flowchart TD
    A([Admin impor laporan bulanan]) --> B{Jenis modem sewa?}
    B -- Beli --> Z([Tidak ada penarikan])
    B -- Sewa --> C{Suspended/Terminated dan belum PAID melewati batas hari?}
    C -- Tidak --> Z2([Selesai])
    C -- Ya --> D{Ada tiket keluhan terbuka?}
    D -- Ya --> E[Tahan, selesaikan tiket dulu] --> Z2
    D -- Tidak --> F[Masuk daftar perlu ditarik]
    F --> G[Sales follow-up: tawarkan perpanjangan]
    G --> H{Pelanggan mau bayar?}
    H -- Ya --> I[Penarikan batal, tunggu laporan berikutnya] --> Z2
    H -- Tidak --> J[Admin jadwalkan penarikan dan tugaskan petugas]
    J --> K[Petugas datang ke titik peta pelanggan]
    K --> L{Modem ditemukan?}
    L -- Tidak --> M[Status gagal, catat alasan untuk admin] --> Z2
    L -- Ya --> N[Scan SN, foto, konfirmasi ditarik]
    N --> O[Status modem retur_pelanggan]
    O --> P{Admin cek fisik: layak?}
    P -- Ya --> Q[Kembali ke gudang, siap dibawa sales lagi]
    P -- Tidak --> R[Status rusak]
    Q --> Z2
    R --> Z2
```

## 8. ERD dan kamus data

Database terdiri dari 16 tabel di PostgreSQL (Supabase). `devices.serial_number` adalah pusatnya: tabel stok, perpindahan, penjualan sales, dan laporan MyRepublic semuanya terhubung lewat SN.

```mermaid
erDiagram
    AREAS ||--o{ PROFILES : wilayah
    ASMS ||--o{ PROFILES : atasan
    MATERIALS ||--o{ DEVICES : jenis
    STOCK_BATCHES ||--o{ DEVICES : po
    PROFILES ||--o{ DEVICES : dipegang
    DEVICES ||--o{ DEVICE_MOVEMENTS : riwayat
    PROFILES ||--o{ DEVICE_MOVEMENTS : pelaku
    DEVICES ||--o{ FIELD_SALES : terjual
    PROFILES ||--o{ FIELD_SALES : input
    PLANS ||--o{ FIELD_SALES : paket
    DEVICES ||--o| SUBSCRIPTIONS : sn_cpe
    IMPORT_BATCHES ||--o{ SUBSCRIPTIONS : impor
    SUBSCRIPTIONS ||--o{ MONTHLY_BILLINGS : per_bulan
    IMPORT_BATCHES ||--o{ MONTHLY_BILLINGS : impor
    FIELD_SALES ||--o{ FOLLOWUPS : dihubungi
    PROFILES ||--o{ FOLLOWUPS : oleh
    FIELD_SALES ||--o{ TICKETS : keluhan
    PROFILES ||--o{ TICKETS : dibuat
    TICKETS ||--o{ FOLLOWUPS : konfirmasi
    FIELD_SALES ||--o{ DEVICE_PICKUPS : penarikan
    PROFILES ||--o{ DEVICE_PICKUPS : petugas
    SUBSCRIPTIONS ||--o{ RECON_ISSUES : masalah
    FIELD_SALES ||--o{ RECON_ISSUES : masalah

    PROFILES {
        uuid id PK
        string full_name
        string role
        string sales_agent_code UK
        string phone
        int area_id FK
        int asm_id FK
        bool must_change_password
        bool is_active
    }
    AREAS {
        int id PK
        string name
    }
    ASMS {
        int id PK
        string asm_code UK
        string asm_name
        string bsm_code
        string bsm_name
    }
    MATERIALS {
        int id PK
        string material_code UK
        string name
    }
    PLANS {
        int id PK
        string name UK
        int price_before_tax
    }
    STOCK_BATCHES {
        int id PK
        string po_number
        date received_at
        int qty_expected
        string status
    }
    DEVICES {
        int id PK
        string serial_number UK
        string imei UK
        int material_id FK
        int batch_id FK
        uuid holder_id FK
        string status
        timestamp updated_at
    }
    DEVICE_MOVEMENTS {
        int id PK
        int device_id FK
        string type
        string from_status
        string to_status
        uuid from_user_id FK
        uuid to_user_id FK
        uuid actor_id FK
        string note
        float lat
        float lng
        timestamp created_at
    }
    FIELD_SALES {
        int id PK
        int device_id FK
        uuid sales_id FK
        int plan_id FK
        string customer_name
        string customer_phone
        string nik_last4
        string address
        string village
        int area_id FK
        float lat
        float lng
        float gps_accuracy_m
        bool location_manual
        string photo_house_path
        string photo_device_path
        string ownership_type
        string match_status
        string sale_status
        timestamp sold_at
    }
    IMPORT_BATCHES {
        int id PK
        string file_name
        string month
        int rows_total
        int rows_matched
        uuid imported_by FK
        timestamp created_at
    }
    SUBSCRIPTIONS {
        string fab_no PK
        string subscription_id UK
        string order_id
        string work_order_number
        string sn_cpe FK
        string imsi
        string msisdn
        string customer_name_masked
        string sales_agent_code
        string plan
        string site_name
        string city
        string order_type
        string order_status
        string delivery_status
        date order_date
        date activation_date
        int import_batch_id FK
    }
    MONTHLY_BILLINGS {
        int id PK
        string fab_no FK
        string month
        string service_status
        int invoice_amount
        string invoice_status
        int payment_amount
        string payment_method
        int revenue_before_tax
        int import_batch_id FK
    }
    FOLLOWUPS {
        int id PK
        int field_sale_id FK
        int ticket_id FK
        uuid user_id FK
        string type
        string channel
        string result
        string notes
        int rating
        date due_at
        date next_followup_at
        string status
    }
    RECON_ISSUES {
        int id PK
        string type
        string fab_no FK
        int field_sale_id FK
        string sn
        string status
        string resolution_note
        uuid resolved_by FK
    }
    TICKETS {
        int id PK
        int field_sale_id FK
        int device_id FK
        uuid created_by FK
        string category
        string description
        string photo_path
        string status
        int reopen_count
        timestamp created_at
        timestamp resolved_at
    }
    DEVICE_PICKUPS {
        int id PK
        int field_sale_id FK
        int device_id FK
        string reason
        string status
        date scheduled_at
        string photo_path
        timestamp picked_at
        string note
        uuid assigned_to FK
    }
```

### 8.1 Nilai enum

| Kolom | Nilai |
| --- | --- |
| `profiles.role` | admin, sales |
| `devices.status` | gudang, dibawa, terjual, aktif, retur\_pelanggan, rusak |
| `device_movements.type` | masuk, keluar, transfer, retur, terjual, batal\_jual, aktif, tarik, rusak |
| `stock_batches.status` | terbuka, selesai |
| `field_sales.ownership_type` | sewa, beli |
| `field_sales.match_status` | menunggu, cocok, beda |
| `field_sales.sale_status` | aktif, dibatalkan |
| `followups.type` | cek\_instalasi, sapa, reminder\_bayar, konfirmasi\_perbaikan, tawar\_perpanjangan |
| `followups.channel` | wa, telepon, kunjungan |
| `followups.result` | respon, tidak\_respon, sudah\_bisa, belum\_bisa |
| `followups.status` | terjadwal, selesai |
| `tickets.category` | wifi\_tidak\_konek, sinyal\_lemah, lambat, modem\_rusak, lainnya |
| `tickets.status` | baru, ditangani, menunggu\_konfirmasi, selesai |
| `device_pickups.status` | perlu\_ditarik, dijadwalkan, ditarik, batal, gagal |
| `recon_issues.type` | sn\_asing, belum\_diinput, sales\_beda, belum\_di\_laporan, jenis\_beda |
| `recon_issues.status` | terbuka, selesai |

### 8.2 Pemetaan kolom laporan MyRepublic

Semua 32 kolom laporan masuk ke dua tabel. Kolom yang sama untuk setiap bulan disimpan di `subscriptions`. Kolom yang berubah tiap bulan disimpan di `monthly_billings`.

| Kolom laporan | Tabel.kolom |
| --- | --- |
| FAB No. | `subscriptions.fab_no` (kunci) |
| subscription\_id, order\_id, work\_order\_number | `subscriptions.*` |
| name | `subscriptions.customer_name_masked` (tersamar, contoh ZULKI\*\*\*) |
| order\_date, order\_type, order\_status, plan | `subscriptions.*` |
| sales\_agent\_code | `subscriptions.sales_agent_code`, dicocokkan ke `profiles.sales_agent_code` |
| sales\_agent\_name, asm, asm\_name, bsm, bsm\_name | Dicocokkan ke `profiles` dan `asms`, tidak disimpan ulang |
| site\_name, city, delivery\_status, delivery\_type | `subscriptions.*` |
| service\_activation\_date, activation\_date | `subscriptions.activation_date` |
| sn\_cpe | `subscriptions.sn_cpe`, dicocokkan ke `devices.serial_number` |
| imsi, msisdn | `subscriptions.*` |
| month | `monthly_billings.month` |
| service\_status | `monthly_billings.service_status` |
| invoice\_amount, invoice\_status, payment\_amount, payment\_method, revenue\_before\_tax | `monthly_billings.*` |
| CPE Status | `monthly_billings` (tambahan kolom `cpe_status`, contoh Rent CPE) |

### 8.3 Indeks dan constraint penting

- `devices.serial_number` dan `devices.imei`: UNIQUE.
- `profiles.sales_agent_code`: UNIQUE.
- `monthly_billings (fab_no, month)`: UNIQUE, supaya impor ulang bulan yang sama tidak menduplikasi.
- `field_sales.device_id`: hanya boleh ada satu penjualan berstatus aktif per modem (partial unique index `WHERE sale_status = 'aktif'`).
- Indeks pada `devices.holder_id`, `devices.status`, `subscriptions.sn_cpe`, dan `followups.due_at` untuk mempercepat dashboard dan daftar tugas.

## 9. Halaman, arsitektur, dan tech stack

Aplikasinya satu proyek Next.js dengan dua area halaman, `/admin` dan `/sales`. Database, login, dan penyimpanan foto memakai Supabase, dan aplikasinya di-deploy ke Vercel.

### 9.1 Arsitektur

```mermaid
flowchart LR
    subgraph KLIEN[Browser]
        HP[HP Sales - PWA<br/>scan SN, GPS, foto]
        PC[Laptop Admin<br/>stok, impor, peta]
    end
    subgraph VERCEL[Vercel]
        NEXT[Next.js App Router<br/>middleware cek peran<br/>server actions]
    end
    subgraph SUPA[Supabase]
        AUTH[Auth<br/>email + password]
        DB[(PostgreSQL<br/>RLS per peran)]
        ST[Storage<br/>bucket foto privat]
        CRON[pg_cron<br/>cek harian]
    end
    OSM[OpenStreetMap tiles]
    HP --> NEXT
    PC --> NEXT
    NEXT --> AUTH
    NEXT --> DB
    NEXT --> ST
    CRON --> DB
    HP -.-> OSM
    PC -.-> OSM
```

### 9.2 Tech stack

| Bagian | Pilihan | Fungsi |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript | Halaman admin dan sales, server actions |
| UI | Tailwind CSS + shadcn/ui | Komponen form, tabel, dialog |
| Database | Supabase PostgreSQL | Data utama, RLS, function untuk transisi status |
| Login | Supabase Auth (`@supabase/ssr`) | Sesi di cookie, dibaca middleware |
| Foto | Supabase Storage (bucket privat) | Foto rumah dan modem, dibuka dengan signed URL |
| Scan SN | `html5-qrcode` atau `@zxing/browser` | Baca barcode SN/IMEI lewat kamera HP |
| Peta | Leaflet + `react-leaflet` + OpenStreetMap | Peta titik pelanggan, geser titik manual |
| Impor Excel | SheetJS (`xlsx`) | Baca file laporan MyRepublic di browser admin |
| Kompres foto | `browser-image-compression` | Foto sekitar 300 KB sebelum upload |
| Offline | PWA (service worker) + IndexedDB | Antrean form penjualan saat tidak ada sinyal |
| Tugas terjadwal | Supabase `pg_cron` | Cek harian: penjualan lebih dari 7 hari belum cocok, stok lebih dari 7 hari, jadwal follow-up |
| Deploy | Vercel | HTTPS otomatis |

Transisi status modem sebaiknya dibuat sebagai function PostgreSQL (contoh `sell_device()`, `transfer_device()`). Satu function mengubah `devices`, menulis `device_movements`, dan membuat `field_sales` dalam satu transaksi, jadi data tidak setengah tersimpan.

### 9.3 Daftar halaman

| Halaman | URL | Peran | Isi utama |
| --- | --- | --- | --- |
| Login | `/login` | Semua | Kode sales/email, password |
| Ganti password | `/akun/password` | Semua | Wajib saat login pertama |
| Dashboard | `/admin/dashboard` | Admin | Kartu ringkasan, grafik masuk vs keluar per minggu, tiket terbuka, modem perlu ditarik |
| Stok masuk | `/admin/po` | Admin | Daftar batch PO, scan SN ke batch |
| Data modem | `/admin/modem` | Admin | Tabel semua modem, filter status/pemegang/sewa-beli, detail + riwayat |
| Serah terima | `/admin/distribusi` | Admin | Pilih sales, scan banyak SN, terima retur |
| Sales | `/admin/sales` | Admin | Kelola akun sales, area, ASM, stok dan pelanggan per sales |
| Pelanggan | `/admin/pelanggan` | Admin | Semua pelanggan, filter per sales/area, detail + riwayat tiket dan follow-up |
| Keluhan | `/admin/keluhan` | Admin | Daftar tiket, ubah status, tiket lebih dari 3 hari ditandai |
| Penarikan | `/admin/penarikan` | Admin | Modem sewa perlu ditarik, jadwal, petugas, hasil cek fisik |
| Impor laporan | `/admin/impor` | Admin | Unggah Excel, pratinjau, riwayat impor |
| Rekonsiliasi | `/admin/rekonsiliasi` | Admin | Daftar pengecualian, selesaikan dengan catatan |
| Peta | `/admin/peta` | Admin | Semua titik pelanggan, filter area/sales/status, tanda tiket terbuka |
| Laporan | `/admin/laporan` | Admin | Rekap per sales, area, bulan, ekspor Excel |
| Beranda sales | `/sales/beranda` | Sales | Jumlah modem dipegang, terjual bulan ini, tugas follow-up dan penarikan hari ini |
| Modem saya | `/sales/modem` | Sales | Daftar modem dipegang, transfer, ajukan retur |
| Jual | `/sales/jual` | Sales | Scan SN, form pelanggan, sewa/beli, GPS, foto |
| Pelanggan saya | `/sales/pelanggan` | Sales | Daftar dan peta pelanggan yang dipasangnya, buat tiket keluhan |
| Follow-up | `/sales/followup` | Sales | Tugas hari ini (sapa, bayar, konfirmasi WiFi, tawar perpanjangan), tombol WA, catat hasil |
| Penarikan | `/sales/penarikan` | Sales | Penarikan yang ditugaskan, scan SN, foto, konfirmasi |

## 10. Tahapan pengembangan dan kriteria selesai

Pengembangan dibagi 4 tahap. Tahap 1 dan 2 sudah cukup untuk mulai dipakai sales di lapangan. Tahap 3 dan 4 menambah pencocokan otomatis, peta, dan follow-up.

### Tahap 1 — Fondasi dan stok

- [ ] Proyek Next.js + Supabase, skema database, enum, dan policy RLS
- [ ] Login kode sales/email, ganti password wajib, middleware per peran
- [ ] Kelola akun sales, area, ASM, material, paket
- [ ] Batch PO dan scan SN masuk dengan validasi SN unik dan IMEI
- [ ] Halaman data modem dengan riwayat perpindahan

Selesai jika admin bisa memasukkan satu batch PO lewat scan, dan SN dobel ditolak.

### Tahap 2 — Distribusi dan penjualan lapangan

- [ ] Serah terima modem ke sales (scan banyak SN)
- [ ] Transfer antar sales dengan konfirmasi dan retur ke gudang
- [ ] Form jual: scan SN, data pelanggan, GPS dengan akurasi, 2 foto terkompres
- [ ] Function `sell_device()` dalam satu transaksi
- [ ] Beranda dan halaman modem saya untuk sales

Selesai jika sales bisa menjual modem dari HP dalam waktu kurang dari 3 menit, dan modem milik sales lain tidak bisa dijual.

### Tahap 3 — Impor dan rekonsiliasi

- [ ] Impor Excel 32 kolom dengan pratinjau dan upsert
- [ ] Pencocokan otomatis lewat `sn_cpe` dan daftar pengecualian
- [ ] Cek harian lewat `pg_cron` untuk penjualan yang belum muncul di laporan

Selesai jika file laporan November berhasil diimpor, baris contoh (FAB No 2026110112188, SN 323961966677) cocok dengan penjualan sales, dan impor ulang file yang sama tidak membuat data dobel.

### Tahap 4 — Peta, dashboard, dan follow-up

- [ ] Peta titik pelanggan dengan filter dan warna status
- [ ] Dashboard ringkasan dan laporan per sales/area, ekspor Excel
- [ ] Jadwal follow-up otomatis, tombol WhatsApp dengan template, catat hasil
- [ ] Tiket keluhan dengan alur konfirmasi "WiFi sudah bisa" ke pelanggan
- [ ] Penarikan modem sewa yang tidak diperpanjang
- [ ] Mode offline (PWA) untuk form jual

Selesai jika admin bisa melihat semua titik pelanggan di peta, dan pelanggan Suspended otomatis muncul di daftar follow-up sales pemiliknya.

### Hal yang perlu dipastikan dengan GMU

- [ ] Batas akurasi GPS: apakah 50 m sudah cukup untuk area pedesaan?
- [ ] Isi template pesan WhatsApp untuk sapa dan pengingat bayar
- [ ] Data pelanggan apa saja yang boleh disimpan (NIK, foto rumah)
- [ ] Apakah ASM perlu akun sendiri (lihat saja) di tahap berikutnya
- [ ] Nilai `CPE Status` di laporan untuk modem beli (sewa = Rent CPE)
- [ ] Batas hari sebelum modem sewa ditarik (usulan 30 hari) dan siapa yang bertugas menarik
