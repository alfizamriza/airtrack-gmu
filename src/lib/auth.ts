import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import type { Tables } from "@/types/database"
import { ROLE_HOME } from "@/lib/roles"
import { AuthError } from "@/lib/errors"

export type Profile = Pick<
  Tables<"profiles">,
  "id" | "full_name" | "role" | "sales_agent_code" | "must_change_password" | "is_active"
>

export { ROLE_HOME }

// Data Access Layer: verifikasi sesi di server (getClaims memverifikasi JWT),
// lalu ambil profil. Di-cache per request.
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return null

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, sales_agent_code, must_change_password, is_active")
    .eq("id", userId)
    .maybeSingle()

  return profile
})

// Untuk layout dan halaman: redirect kalau tidak berhak.
export async function requireProfile(role?: Profile["role"]): Promise<Profile> {
  const profile = await getCurrentProfile()
  if (!profile || !profile.is_active) redirect("/login")
  if (profile.must_change_password) redirect("/akun/password")
  if (role && profile.role !== role) redirect(ROLE_HOME[profile.role])
  return profile
}

export { AuthError }

// Untuk server action: lempar error, bukan redirect.
export async function assertAdmin(): Promise<Profile> {
  const profile = await getCurrentProfile()
  if (!profile || !profile.is_active || profile.role !== "admin") {
    throw new AuthError("Akses ditolak. Hanya admin yang bisa melakukan ini.")
  }
  return profile
}

// Untuk server action sales: lempar error, bukan redirect.
export async function assertSales(): Promise<Profile> {
  const profile = await getCurrentProfile()
  if (!profile || !profile.is_active || profile.role !== "sales") {
    throw new AuthError("Akses ditolak. Masuk lagi dengan akun sales.")
  }
  if (profile.must_change_password) throw new AuthError("Ganti password dulu sebelum melanjutkan.")
  return profile
}
