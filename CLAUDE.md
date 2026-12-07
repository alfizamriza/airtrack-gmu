@AGENTS.md

## Aturan desain

Semua UI wajib mengikuti `docs/DESIGN.md`. Jangan menulis hex warna langsung di komponen, pakai token.

## Aturan pengujian

Jangan membuat sesi uji dengan magic link, `generateLink`, `SUPABASE_SECRET_KEY`, atau cara lain yang melewati login biasa. Uji yang butuh login selalu dilakukan pemilik proyek sendiri di browser. Agen cukup menjalankan `npm run lint`, `npm run build`, uji rute tanpa login, dan membaca log server dev (`.next/dev/logs/next-development.log`).

## Pola komponen server yang membaca sesi (cacheComponents + partialPrefetching)

Proyek ini menyalakan `cacheComponents` dan `partialPrefetching`. Membaca jam (`Date.now()`, `new Date()`) atau angka acak saat prerender memicu error "Blocking Route". auth-js Supabase membaca `Date.now()` di `getClaims()`, `getSession()`, dan setiap query.

1. Akses sesi dan data di server selalu lewat `createClient()` dari `src/lib/supabase/server.ts`, atau lewat `getCurrentProfile()` / `requireProfile()` / `assertAdmin()` dari `src/lib/auth.ts`. `createClient()` sudah memanggil `await io()` sebelum `cookies()`, jadi semua kode setelahnya keluar dari prerender. Jangan membuat `createServerClient` baru di tempat lain.
2. Komponen yang membaca sesi atau data dibungkus `<Suspense>` dengan fallback skeleton yang deterministik. Judul halaman dan bagian statis tetap di luar boundary.
3. Jangan `await` sesi di level atas layout. Taruh di komponen kecil di dalam `<Suspense>` (contoh: `AdminUser` di `src/app/admin/layout.tsx`).
4. Membaca jam atau angka acak di Server Component (termasuk `todayWib()`) hanya boleh setelah `await io()` atau setelah `createClient()`. Fallback `<Suspense>`, `loading.tsx`, dan `error.tsx` tidak boleh membaca jam sama sekali.
5. `createAdminClient()` (secret key) tidak memanggil `io()`. Kalau terpaksa dipakai di Server Component, panggil `await io()` lebih dulu.
6. Client Component yang memakai `usePathname()`, `useSearchParams()`, atau `useParams()` juga wajib di dalam `<Suspense>`. Pisahkan bagian tanpa hook sebagai fallback (contoh: `AdminNav` di `src/components/admin/admin-nav.tsx`).
7. Teks yang bergantung pada jam perangkat pengguna (sapaan pagi/siang/sore, "3 menit lalu") dibuat di Client Component kecil, bukan di server.
