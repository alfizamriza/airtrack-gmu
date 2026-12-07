"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentProfile } from "@/lib/auth"
import { changePasswordSchema } from "@/lib/validations/auth"
import { fieldErrorsOf, type FormState } from "@/lib/form-state"
import { ROLE_HOME } from "@/lib/roles"

export async function changePassword(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const profile = await getCurrentProfile()
  if (!profile || !profile.is_active) redirect("/login")

  const parsed = changePasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  })
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error) }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (error.code === "same_password") {
      return {
        fieldErrors: { password: ["Password baru harus berbeda dari password lama."] },
      }
    }
    if (error.code === "weak_password") {
      return {
        fieldErrors: { password: ["Password terlalu lemah. Gunakan kombinasi huruf dan angka."] },
      }
    }
    return { message: "Password gagal diganti. Coba lagi beberapa saat." }
  }

  const { error: rpcError } = await supabase.rpc("mark_password_changed")
  if (rpcError) {
    return { message: "Password sudah diganti, tapi status akun gagal diperbarui. Coba lagi." }
  }

  redirect(ROLE_HOME[profile.role])
}
