"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  accountIdSchema,
  createAdminSchema,
  createSalesSchema,
  resetPasswordSchema,
  updateSalesSchema,
  type CreateAdminInput,
  type CreateSalesInput,
  type ResetPasswordInput,
  type UpdateSalesInput,
} from "@/lib/validations/account"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"

const PATH = "/admin/sales"
// "Selamanya" untuk ban akun nonaktif (sekitar 100 tahun)
const BAN_FOREVER = "876000h"

function authErrorMessage(code: string | undefined): ActionResult {
  switch (code) {
    case "email_exists":
    case "user_already_exists":
      return { ok: false, fieldErrors: { email: ["Email sudah dipakai akun lain."] } }
    case "weak_password":
      return {
        ok: false,
        fieldErrors: { password: ["Password terlalu lemah. Gunakan kombinasi huruf dan angka."] },
      }
    default:
      return { ok: false, message: "Akun gagal dibuat. Coba lagi beberapa saat." }
  }
}

// F-02: tambah sales
export async function createSales(input: CreateSalesInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = createSalesSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data

    const admin = createAdminClient()
    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("sales_agent_code", v.sales_agent_code)
      .maybeSingle()
    if (existing) {
      return {
        ok: false,
        fieldErrors: { sales_agent_code: [`Kode sales ${v.sales_agent_code} sudah terdaftar.`] },
      }
    }

    const { error } = await admin.auth.admin.createUser({
      email: v.email || `${v.sales_agent_code}@gmu.local`,
      password: v.password,
      email_confirm: true,
      app_metadata: { role: "sales" },
      user_metadata: {
        full_name: v.full_name,
        sales_agent_code: v.sales_agent_code,
        phone: v.phone,
        area_id: v.area_id,
        asm_id: v.asm_id,
      },
    })
    if (error) return authErrorMessage(error.code)

    revalidatePath(PATH)
    return { ok: true, message: `Akun sales ${v.full_name} dibuat. Sales wajib ganti password saat login pertama.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-02 / §2.3: tambah admin
export async function createAdminAccount(input: CreateAdminInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = createAdminSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data

    const { error } = await createAdminClient().auth.admin.createUser({
      email: v.email,
      password: v.password,
      email_confirm: true,
      app_metadata: { role: "admin" },
      user_metadata: { full_name: v.full_name, phone: v.phone },
    })
    if (error) return authErrorMessage(error.code)

    revalidatePath(PATH)
    return { ok: true, message: `Akun admin ${v.full_name} dibuat.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-02: ubah nama, HP, area, ASM
export async function updateSales(input: UpdateSalesInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = updateSalesSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, ...v } = parsed.data

    // Lewat client sesi admin: tetap dijaga RLS is_admin()
    const supabase = await createClient()
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: v.full_name, phone: v.phone || null, area_id: v.area_id, asm_id: v.asm_id })
      .eq("id", id)
      .eq("role", "sales")
    if (error) return { ok: false, message: "Data gagal disimpan. Coba lagi." }

    revalidatePath(PATH)
    return { ok: true, message: "Data sales disimpan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-02: reset password -> sales wajib ganti saat login berikutnya
export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = resetPasswordSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, password } = parsed.data

    const { error } = await createAdminClient().auth.admin.updateUserById(id, { password })
    if (error) {
      return error.code === "weak_password"
        ? authErrorMessage(error.code)
        : { ok: false, message: "Password gagal direset. Coba lagi." }
    }

    const supabase = await createClient()
    const { error: flagError } = await supabase
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", id)
    if (flagError) {
      return {
        ok: false,
        message: "Password sudah diganti, tapi tanda wajib ganti password gagal disimpan. Coba lagi.",
      }
    }

    revalidatePath(PATH)
    return { ok: true, message: "Password sementara disimpan. Akun wajib ganti password saat login." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-02 / §2.3: nonaktifkan. Ditolak kalau masih memegang modem.
export async function deactivateAccount(input: { id: string }): Promise<ActionResult<{ held: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = accountIdSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id } = parsed.data
    if (id === me.id) return { ok: false, message: "Anda tidak bisa menonaktifkan akun sendiri." }

    const supabase = await createClient()
    const { count, error: countError } = await supabase
      .from("devices")
      .select("id", { count: "exact", head: true })
      .eq("holder_id", id)
      .eq("status", "dibawa")
    if (countError) return { ok: false, message: "Gagal memeriksa modem yang dipegang. Coba lagi." }
    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: `Akun masih memegang ${count} modem. Pindahkan ke sales lain atau terima retur dulu, lalu nonaktifkan.`,
      }
    }

    const { error } = await supabase.from("profiles").update({ is_active: false }).eq("id", id)
    if (error) return { ok: false, message: "Akun gagal dinonaktifkan. Coba lagi." }

    const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, {
      ban_duration: BAN_FOREVER,
    })
    if (banError) {
      // Profil sudah nonaktif, proxy tetap menolak login. Laporkan supaya bisa diulang.
      revalidatePath(PATH)
      return { ok: false, message: "Akun dinonaktifkan, tapi blokir login di Auth gagal. Ulangi nonaktifkan." }
    }

    revalidatePath(PATH)
    return { ok: true, message: "Akun dinonaktifkan. Riwayat modem dan penjualannya tetap tersimpan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Aktifkan kembali: is_active = true dan hapus ban
export async function reactivateAccount(input: { id: string }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = accountIdSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id } = parsed.data

    const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, {
      ban_duration: "none",
    })
    if (banError) return { ok: false, message: "Blokir login gagal dihapus. Coba lagi." }

    const supabase = await createClient()
    const { error } = await supabase.from("profiles").update({ is_active: true }).eq("id", id)
    if (error) return { ok: false, message: "Akun gagal diaktifkan. Coba lagi." }

    revalidatePath(PATH)
    return { ok: true, message: "Akun aktif kembali." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
