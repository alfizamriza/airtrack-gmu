"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { resolveIssueSchema, type ResolveIssueInput } from "@/lib/validations/recon"

// F-30: selesaikan pengecualian dengan catatan, opsional terapkan perbaikan (RPC resolve_recon_issue)
export async function resolveIssue(input: ResolveIssueInput & { sn?: string | null }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = resolveIssueSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, note, apply } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("resolve_recon_issue", { p_issue_id: id, p_note: note, p_apply: apply })
    if (error) {
      const raw = error.message
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa menyelesaikan pengecualian." }
      if (/sudah diselesaikan/.test(raw)) return { ok: false, message: "Pengecualian ini sudah diselesaikan. Muat ulang halaman." }
      if (/tidak aktif|tidak ditemukan|hanya bisa diselesaikan|wajib/.test(raw)) return { ok: false, message: `${raw}.` }
      return { ok: false, message: "Pengecualian gagal diselesaikan. Coba lagi." }
    }

    revalidatePath("/admin/rekonsiliasi")
    revalidatePath("/admin/dashboard")
    if (input.sn) revalidatePath(`/admin/modem/${encodeURIComponent(input.sn)}`)
    return { ok: true, message: apply ? "Perbaikan diterapkan dan pengecualian selesai." : "Pengecualian selesai." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type DailyCheckResult = { notInReport: number; pickups: number }

async function maxId(table: "recon_issues" | "device_pickups"): Promise<number> {
  const supabase = await createClient()
  const { data } = await supabase.from(table).select("id").order("id", { ascending: false }).limit(1).maybeSingle()
  return data?.id ?? 0
}

// Cek harian manual (pg_cron baru di Tahap 4). daily_checks juga membuat daftar penarikan modem.
// Hasil dihitung dari id baru (bukan jam), jadi tidak terpengaruh selisih jam server dan database.
export async function runDailyChecks(): Promise<ActionResult<DailyCheckResult>> {
  try {
    await assertAdmin()
    const supabase = await createClient()
    const [issueBefore, pickupBefore] = await Promise.all([maxId("recon_issues"), maxId("device_pickups")])

    const { error } = await supabase.rpc("daily_checks")
    if (error) {
      if (/Hanya admin/.test(error.message)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa menjalankan cek." }
      return { ok: false, message: "Cek harian gagal dijalankan. Coba lagi." }
    }

    const [issues, pickups] = await Promise.all([
      supabase
        .from("recon_issues")
        .select("id", { count: "exact", head: true })
        .gt("id", issueBefore)
        .eq("type", "belum_di_laporan"),
      supabase.from("device_pickups").select("id", { count: "exact", head: true }).gt("id", pickupBefore),
    ])

    revalidatePath("/admin/rekonsiliasi")
    revalidatePath("/admin/dashboard")
    const data = { notInReport: issues.count ?? 0, pickups: pickups.count ?? 0 }
    return {
      ok: true,
      message:
        data.notInReport + data.pickups === 0
          ? "Cek selesai. Tidak ada temuan baru."
          : `Cek selesai: ${data.notInReport} penjualan belum di laporan, ${data.pickups} modem perlu ditarik.`,
      data,
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}
