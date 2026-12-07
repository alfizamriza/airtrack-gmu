"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loginSchema, SALES_CODE_PATTERN } from "@/lib/validations/auth"
import { fieldErrorsOf, type FormState } from "@/lib/form-state"
import { ROLE_HOME } from "@/lib/roles"

// Pesan sengaja umum: tidak membocorkan kode sales/email mana yang terdaftar.
const GENERIC_ERROR = "Kode/email atau password salah."

// Cari email dari kode sales lewat admin client (pengunjung belum login, RLS menolak).
async function emailFromSalesCode(code: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("sales_agent_code", code)
    .maybeSingle()
  if (!profile) return null

  const { data, error } = await admin.auth.admin.getUserById(profile.id)
  if (error) return null
  return data.user.email ?? null
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error) }
  }

  const { identifier, password } = parsed.data
  const email = SALES_CODE_PATTERN.test(identifier)
    ? await emailFromSalesCode(identifier)
    : identifier.toLowerCase()

  if (!email) return { message: GENERIC_ERROR }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) return { message: GENERIC_ERROR }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, must_change_password, is_active")
    .eq("id", data.user.id)
    .maybeSingle()

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut()
    return { message: GENERIC_ERROR }
  }

  redirect(profile.must_change_password ? "/akun/password" : ROLE_HOME[profile.role])
}
