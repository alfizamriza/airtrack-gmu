"use server"

import { randomInt } from "node:crypto"
import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  accountIdSchema,
  createAdminSchema,
  createSalesSchema,
  resetPasswordSchema,
  teamImportSchema,
  updateSalesSchema,
  type CreateAdminInput,
  type CreateSalesInput,
  type ResetPasswordInput,
  type TeamImportInput,
  type UpdateSalesInput,
} from "@/lib/validations/account"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { nameKey, teamEmail, uniqueEmail } from "@/lib/team-import"
import type { TeamImportResult } from "./types"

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

// Password awal impor tim: 10 karakter, pasti ada huruf besar, huruf kecil, dan angka.
// Huruf/angka yang mirip (0/O, 1/l/I) tidak dipakai supaya mudah dibacakan ke sales.
function generatePassword(): string {
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ"
  const lower = "abcdefghijkmnpqrstuvwxyz"
  const digit = "23456789"
  const all = upper + lower + digit
  const pick = (set: string) => set[randomInt(set.length)]
  const chars = [pick(upper), pick(lower), pick(digit), ...Array.from({ length: 7 }, () => pick(all))]
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join("")
}

// Impor tim dari sheet "04 MASTER TIM": akun sales dibuat satu per satu dengan satu password awal.
// Profil dibuat trigger handle_new_user; must_change_password bawaan true -> wajib ganti saat login pertama.
export async function importTeam(input: TeamImportInput): Promise<ActionResult<TeamImportResult>> {
  try {
    await assertAdmin()
    const parsed = teamImportSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const admin = createAdminClient()

    const { data: profiles, error: profError } = await admin.from("profiles").select("full_name, sales_agent_code")
    if (profError) return { ok: false, message: "Data akun gagal dibaca. Coba lagi." }
    const names = new Set(profiles.map((p) => nameKey(p.full_name)))
    const codes = new Set(profiles.map((p) => p.sales_agent_code).filter(Boolean))

    const taken = new Set<string>()
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) return { ok: false, message: "Daftar akun gagal dibaca. Coba lagi." }
      for (const u of data.users) if (u.email) taken.add(u.email.toLowerCase())
      if (data.users.length < 1000) break
    }

    const password = generatePassword()
    const created: TeamImportResult["created"] = []
    const skipped: TeamImportResult["skipped"] = []
    for (const r of parsed.data.rows) {
      if (names.has(nameKey(r.full_name))) {
        skipped.push({ name: r.full_name, reason: "Sudah ada akun dengan nama ini." })
        continue
      }
      if (r.sales_agent_code && codes.has(r.sales_agent_code)) {
        skipped.push({ name: r.full_name, reason: `Kode sales ${r.sales_agent_code} sudah terdaftar.` })
        continue
      }
      const email = uniqueEmail(teamEmail(r.full_name, r.sales_agent_code), taken)
      const { error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "sales" },
        user_metadata: {
          full_name: r.full_name,
          sales_agent_code: r.sales_agent_code,
          area_id: r.area_id,
        },
      })
      if (error) {
        if (error.code === "weak_password") {
          return { ok: false, message: "Password awal ditolak Supabase. Coba lagi; password baru akan dibuat." }
        }
        skipped.push({
          name: r.full_name,
          reason:
            error.code === "email_exists" || error.code === "user_already_exists"
              ? `Email ${email} sudah dipakai.`
              : "Akun gagal dibuat.",
        })
        continue
      }
      taken.add(email)
      names.add(nameKey(r.full_name))
      if (r.sales_agent_code) codes.add(r.sales_agent_code)
      created.push({ name: r.full_name, email })
    }

    if (created.length > 0) revalidatePath(PATH)
    return {
      ok: true,
      message: `${created.length} akun sales dibuat${skipped.length ? `, ${skipped.length} dilewati` : ""}.`,
      data: { password: created.length > 0 ? password : null, created, skipped },
    }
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
