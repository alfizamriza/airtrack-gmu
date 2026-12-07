import "server-only"
import { createServerClient } from "@supabase/ssr"
import { io } from "next/cache"
import { cookies } from "next/headers"
import type { Database } from "@/types/database"

// Untuk Server Component dan Server Action. Mengikuti RLS user yang login.
export async function createClient() {
  // auth-js membaca Date.now() saat memeriksa kedaluwarsa token (getClaims, getSession,
  // dan setiap query). Dengan cacheComponents + partialPrefetching, cookies() bisa
  // ter-resolve saat runtime prerender, lalu Date.now() memicu error "Blocking Route".
  // io() mengeluarkan semua kode setelahnya dari prerender. Di server action, io()
  // langsung selesai. Lihat docs/messages/blocking-prerender-current-time.md.
  await io()
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Dipanggil dari Server Component: cookie tidak bisa ditulis.
            // Aman diabaikan karena proxy.ts yang menyegarkan sesi.
          }
        },
      },
    }
  )
}
