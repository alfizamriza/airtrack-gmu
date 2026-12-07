# Uji scanner dan stok masuk PO

Panduan ini untuk menguji langkah 5 (F-05 s/d F-10): buat batch PO, scan modem masuk, impor Excel, dan tutup batch.

Data uji yang bisa dipakai:

| Isian | Contoh valid | Contoh tidak valid |
| --- | --- | --- |
| SN | `323961966677`, `TEST000001` | `ab` (terlalu pendek), `SN 001!` (ada spasi/simbol) |
| IMEI | `490154203237518`, `356938035643809` | `490154203237519` (gagal Luhn), `12345` (bukan 15 digit) |

Setiap SN hanya bisa masuk sekali. Untuk uji berulang, pakai SN baru, misalnya `TEST000002`, `TEST000003`, dan seterusnya.

## A. Dari laptop, tanpa kamera

1. Jalankan `npm run dev`, lalu buka `http://localhost:3000` dan login sebagai admin.
2. Buka **Stok Masuk**, klik **Buat batch PO**. Isi nomor PO, tanggal, dan jumlah diharapkan (misalnya 3). Anda langsung masuk ke halaman scan.
3. **Input manual:** klik kolom **SN modem**, ketik SN, tekan Enter. Kolom berganti ke **IMEI (opsional)**. Ketik IMEI lalu Enter, atau langsung Enter untuk menyimpan tanpa IMEI.
   - Kalau tidak perlu IMEI sama sekali, matikan **Isi IMEI juga**. SN langsung tersimpan setelah Enter.
4. **Scanner USB:** colokkan scanner barcode, klik kolom SN sekali, lalu scan. Scanner bekerja seperti keyboard (mengetik kode lalu Enter), jadi alurnya sama dengan input manual. Setelah tiap scan, kolom otomatis kosong dan siap untuk scan berikutnya.
5. Yang perlu dicek:
   - Berhasil: bunyi pendek, bingkai berkilat hijau, SN muncul di **Scan sesi ini**, angka progres naik.
   - SN dobel: scan SN yang sama sekali lagi. Harus muncul bunyi berbeda, kilat merah, dan pesan "SN … sudah terdaftar. Cek di Data Modem."
   - IMEI salah: isi `490154203237519`. Harus ditolak dengan pesan IMEI tidak valid, dan Anda tetap di langkah IMEI untuk SN yang sama.
6. **Impor Excel:** klik **Impor dari Excel**, lalu **Unduh contoh file**. Isi beberapa baris (sertakan satu SN dobel dan satu IMEI salah), pilih file itu, cek pratinjau, lalu klik **Impor**. Ringkasan menampilkan jumlah berhasil dan daftar baris yang gagal beserta alasannya.
7. **Tutup batch:** klik **Tutup batch**. Kalau jumlah discan belum sama dengan jumlah diharapkan, muncul peringatan selisih sebelum batch ditutup. Setelah ditutup, scan dan impor tidak bisa dipakai lagi.

## B. Dari HP Android (kamera)

Kamera di browser hanya jalan lewat HTTPS. Cara paling mudah: tunnel HTTPS gratis dari Cloudflare ke server dev di laptop. HP tidak perlu satu jaringan dengan laptop.

### Persiapan (sekali saja)

Pasang `cloudflared` di laptop (PowerShell):

```powershell
winget install --id Cloudflare.cloudflared
```

Tutup lalu buka lagi terminal setelah instalasi, supaya perintah `cloudflared` dikenali.

### Setiap kali uji

1. **Restart server dev** (Ctrl+C lalu `npm run dev`). Ini perlu sekali setelah perubahan `next.config.ts` di langkah 5, supaya domain tunnel diizinkan.
2. Di terminal kedua, jalankan:

   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```

   Tunggu sampai muncul alamat seperti `https://kata-acak-acak.trycloudflare.com`. Alamat ini berubah setiap kali tunnel dijalankan.
3. Buka alamat itu di **Chrome Android**, lalu login sebagai admin. Sesi login di domain tunnel terpisah dari `localhost`, jadi perlu login lagi.
4. Buka **Stok Masuk**, pilih batch yang masih terbuka, lalu tekan **Scan pakai kamera**. Izinkan akses kamera saat diminta.
5. Arahkan barcode SN ke dalam bingkai teal, dengan jarak sekitar 10–20 cm dan cahaya cukup. Setelah SN terbaca, scan barcode IMEI (atau tekan Simpan dengan kolom kosong untuk melewati IMEI).
6. Cek bunyi, getar (50 ms saat berhasil, 200 ms saat gagal), dan kilat hijau/merah.
7. Selesai uji: tekan Ctrl+C di terminal `cloudflared` untuk menutup tunnel.

### Keamanan selama tunnel aktif

- Selama tunnel berjalan, siapa pun yang tahu alamatnya bisa membuka server dev Anda (tetap perlu login). Jangan bagikan alamatnya, dan tutup tunnel setelah selesai.
- `SUPABASE_SECRET_KEY` tetap hanya di server dan tidak pernah dikirim ke browser.
- Izin domain tunnel (`*.trycloudflare.com`) hanya aktif saat `next dev`. Build dan produksi tidak terpengaruh. Lihat `next.config.ts`.

### Kalau ada masalah

| Gejala | Penyebab dan solusi |
| --- | --- |
| Tombol simpan gagal dengan error server action / "Invalid Server Actions request" | Server dev belum direstart setelah perubahan `next.config.ts`. Restart `npm run dev`. |
| Muncul "Kamera butuh koneksi HTTPS" | Halaman dibuka lewat `http://`. Pakai alamat `https://…trycloudflare.com`. |
| Muncul "Izin kamera ditolak" | Di Chrome: ikon gembok di bilah alamat, **Izin**, **Kamera**, pilih **Izinkan**. Muat ulang halaman. |
| Barcode lama terbaca | Tambah cahaya, tahan HP diam, dekatkan sampai barcode memenuhi bingkai. Kalau tetap gagal, ketik SN manual. |
| Halaman tidak berubah otomatis saat kode diubah | Normal lewat tunnel kalau koneksi lambat. Muat ulang halaman. |
