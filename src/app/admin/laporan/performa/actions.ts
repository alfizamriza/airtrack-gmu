"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import {
  periodSettingsSchema,
  shareLinkCreateSchema,
  shareLinkRevokeSchema,
  type PeriodSettingsInput,
} from "@/lib/validations/performance"

function revalidateReport() {
  revalidatePath("/admin/laporan/performa")
}

// Hari kerja + target per sales untuk satu periode
export async function savePeriodSettings(input: PeriodSettingsInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = periodSettingsSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { period, working_days, targets } = parsed.data
    const supabase = await createClient()

    const wd =
      working_days === null
        ? await supabase.from("report_periods").delete().eq("period", period)
        : await supabase.from("report_periods").upsert({ period, working_days }, { onConflict: "period" })
    if (wd.error) return { ok: false, message: "Hari kerja gagal disimpan. Coba lagi." }

    const upserts = targets
      .filter((t): t is { sales_id: string; target: number } => t.target !== null)
      .map((t) => ({ period, sales_id: t.sales_id, target: t.target }))
    const removed = targets.filter((t) => t.target === null).map((t) => t.sales_id)

    if (upserts.length > 0) {
      const { error } = await supabase.from("sales_targets").upsert(upserts, { onConflict: "period,sales_id" })
      if (error) return { ok: false, message: "Target gagal disimpan. Coba lagi." }
    }
    if (removed.length > 0) {
      const { error } = await supabase.from("sales_targets").delete().eq("period", period).in("sales_id", removed)
      if (error) return { ok: false, message: "Target kosong gagal dihapus. Coba lagi." }
    }

    revalidateReport()
    return { ok: true, message: "Pengaturan periode disimpan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Link baca publik /r/<token>; token dan masa berlaku dibuat database
export async function createShareLink(input: { period: string }): Promise<ActionResult<{ token: string }>> {
  try {
    await assertAdmin()
    const parsed = shareLinkCreateSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("report_share_links")
      .insert({ period: parsed.data.period })
      .select("token")
      .single()
    if (error) return { ok: false, message: "Link gagal dibuat. Coba lagi." }
    revalidateReport()
    return { ok: true, message: "Link dibuat dan disalin.", data: { token: data.token } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export async function revokeShareLink(input: { token: string }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = shareLinkRevokeSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    const { error } = await supabase
      .from("report_share_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token", parsed.data.token)
      .is("revoked_at", null)
    if (error) return { ok: false, message: "Link gagal dicabut. Coba lagi." }
    revalidateReport()
    return { ok: true, message: "Link dicabut. Orang yang membukanya tidak bisa melihat laporan lagi." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
