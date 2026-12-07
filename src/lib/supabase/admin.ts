import "server-only"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "@/types/database"

// Client dengan secret key: MENEMBUS RLS. Hanya untuk server action admin
// dan pencarian kode sales saat login. Jangan pernah diimpor dari komponen client.
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
