"use server"

import { revalidatePath } from "next/cache"
import { assertSales } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import {
  agentRecruitSchema,
  deleteAgentRecruitSchema,
  type AgentRecruitInput,
  type DeleteAgentRecruitInput,
} from "@/lib/validations/agent"

const DUPLICATE_PHONE = "Nomor ini sudah tercatat sebagai agen (menunggu verifikasi atau terverifikasi)."

function refresh() {
  revalidatePath("/sales/agen")
  revalidatePath("/admin/agen")
}

// Sales mencatat calon agen baru, atau mengubah calon yang belum diverifikasi.
// RLS: sales hanya miliknya dan hanya status calon; tanggal rekrut diisi server.
export async function saveAgentRecruit(input: AgentRecruitInput): Promise<ActionResult> {
  try {
    const me = await assertSales()
    const parsed = agentRecruitSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, agent_name, agent_phone, area_id, note } = parsed.data
    const supabase = await createClient()
    const values = { agent_name, agent_phone, area_id, note: note || null }

    if (id) {
      const { data, error } = await supabase
        .from("agent_recruits")
        .update(values)
        .eq("id", id)
        .eq("sales_id", me.id)
        .eq("status", "calon")
        .select("id")
        .maybeSingle()
      if (error) {
        if (error.code === "23505") return { ok: false, fieldErrors: { agent_phone: [DUPLICATE_PHONE] } }
        return { ok: false, message: "Data agen gagal disimpan. Coba lagi." }
      }
      if (!data) return { ok: false, message: "Agen ini sudah diperiksa admin, jadi tidak bisa diubah lagi." }
      refresh()
      return { ok: true, message: "Data agen diperbarui." }
    }

    const { error } = await supabase.from("agent_recruits").insert({ ...values, sales_id: me.id })
    if (error) {
      if (error.code === "23505") return { ok: false, fieldErrors: { agent_phone: [DUPLICATE_PHONE] } }
      return { ok: false, message: "Calon agen gagal dicatat. Coba lagi." }
    }
    refresh()
    return { ok: true, message: "Calon agen dicatat. Admin akan memverifikasi." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Sales menghapus calon agen miliknya yang belum diverifikasi (salah catat)
export async function deleteAgentRecruit(input: DeleteAgentRecruitInput): Promise<ActionResult> {
  try {
    const me = await assertSales()
    const parsed = deleteAgentRecruitSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()

    const { data, error } = await supabase
      .from("agent_recruits")
      .delete()
      .eq("id", parsed.data.id)
      .eq("sales_id", me.id)
      .eq("status", "calon")
      .select("id")
      .maybeSingle()
    if (error) return { ok: false, message: "Calon agen gagal dihapus. Coba lagi." }
    if (!data) return { ok: false, message: "Agen ini sudah diperiksa admin, jadi tidak bisa dihapus." }
    refresh()
    return { ok: true, message: "Calon agen dihapus." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
