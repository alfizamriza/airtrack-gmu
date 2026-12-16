"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { importChunkSchema, previewSchema, startImportSchema, type ImportChunkInput } from "@/lib/validations/report"
import type { Database } from "@/types/database"

type ReconType = Database["public"]["Enums"]["recon_type"]

// F-25: pratinjau. FAB yang sudah ada (baris diperbarui) dan tagihan bulan ini yang akan ditimpa.
export async function previewReport(input: {
  period: string
  fabs: string[]
}): Promise<ActionResult<{ existing: string[]; billed: string[] }>> {
  try {
    await assertAdmin()
    const parsed = previewSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { period, fabs } = parsed.data
    if (fabs.length === 0) return { ok: true, data: { existing: [], billed: [] } }

    const supabase = await createClient()
    const [subs, bills] = await Promise.all([
      supabase.from("subscriptions").select("fab_no").in("fab_no", fabs),
      supabase.from("monthly_billings").select("fab_no").eq("period", period).in("fab_no", fabs),
    ])
    if (subs.error || bills.error) return { ok: false, message: "Pratinjau gagal dimuat. Coba lagi." }
    return {
      ok: true,
      data: { existing: subs.data.map((s) => s.fab_no), billed: bills.data.map((b) => b.fab_no) },
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-27: catat riwayat impor (nama file, bulan, pengimpor)
export async function startImport(input: { file_name: string; period: string }): Promise<ActionResult<{ id: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = startImportSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)

    const supabase = await createClient()
    const { data, error } = await supabase
      .from("import_batches")
      .insert({ file_name: parsed.data.file_name, period: parsed.data.period, imported_by: me.id })
      .select("id")
      .single()
    if (error) return { ok: false, message: "Impor gagal dimulai. Coba lagi." }
    return { ok: true, data: { id: data.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-26: upsert satu potongan. subscriptions per fab_no, monthly_billings per fab_no + period.
// Aman diulang: impor ulang file yang sama menimpa baris yang sama, tidak menambah.
export async function importChunk(input: ImportChunkInput): Promise<ActionResult<{ saved: number }>> {
  try {
    await assertAdmin()
    const parsed = importChunkSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: "Data potongan tidak valid. Muat ulang file lalu coba lagi." }
    const { batch_id, period, rows } = parsed.data

    const supabase = await createClient()
    const { error: subError } = await supabase.from("subscriptions").upsert(
      rows.map((r) => ({ ...r.sub, import_batch_id: batch_id })),
      { onConflict: "fab_no" }
    )
    if (subError) {
      if (subError.code === "23505" && /subscription_id/.test(subError.message + (subError.details ?? ""))) {
        return {
          ok: false,
          message: "Ada subscription_id yang sudah dipakai FAB No. lain di database. Periksa baris di potongan ini.",
        }
      }
      return {
        ok: false,
        message: "Data langganan gagal disimpan. Tekan Simpan lagi; baris yang sudah masuk tidak dobel.",
      }
    }

    const { error: billError } = await supabase.from("monthly_billings").upsert(
      rows.map((r) => ({ ...r.bill, fab_no: r.sub.fab_no, period, import_batch_id: batch_id })),
      { onConflict: "fab_no,period" }
    )
    if (billError) {
      return {
        ok: false,
        message: "Data tagihan gagal disimpan. Tekan Simpan lagi; baris yang sudah masuk tidak dobel.",
      }
    }

    return { ok: true, data: { saved: rows.length } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type ImportSummary = {
  total: number
  matched: number
  issues: Partial<Record<ReconType, number>>
  // Opsi "Buat pelanggan lama": jumlah yang dibuat dan peringatannya
  legacy: number
  legacyNoSales: number
  legacyUnknownCpe: number
  unmappedCities: { city: string; count: number }[]
  // Pengecualian lama (SN asing, belum diinput) yang tertutup otomatis karena sekarang cocok
  closed: number
  // Dari status layanan laporan terbaru
  pickups: number // penarikan baru (Dismantle/Disconnected/Terminated, sewa)
  pickupsCancelled: number // penarikan dibatalkan karena Active lagi
  reminders: number // pengingat bayar baru
}

// Hasil jsonb reconcile_import
function parseReconcile(raw: unknown) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)
  const cities = Array.isArray(o.unmapped_cities) ? o.unmapped_cities : []
  return {
    matched: n(o.matched),
    legacy: n(o.legacy),
    legacyNoSales: n(o.legacy_no_sales),
    legacyUnknownCpe: n(o.legacy_unknown_cpe),
    closed: n(o.closed),
    pickups: n(o.pickups),
    pickupsCancelled: n(o.pickups_cancelled),
    reminders: n(o.reminders),
    unmappedCities: cities.flatMap((c) =>
      c && typeof c === "object" && typeof (c as { city?: unknown }).city === "string"
        ? [{ city: (c as { city: string }).city, count: n((c as { count?: unknown }).count) }]
        : []
    ),
  }
}

// F-28: cocokkan sn_cpe dengan modem (RPC reconcile_import), lalu hitung pengecualian baru
export async function finishImport(input: {
  batch_id: number
  create_legacy?: boolean
}): Promise<ActionResult<ImportSummary>> {
  try {
    await assertAdmin()
    const batchId = Number(input.batch_id)
    if (!Number.isInteger(batchId) || batchId <= 0) return { ok: false, message: "Batch impor tidak valid." }

    const supabase = await createClient()
    const { data: batch, error: batchError } = await supabase
      .from("import_batches")
      .select("created_at")
      .eq("id", batchId)
      .single()
    if (batchError) return { ok: false, message: "Batch impor tidak ditemukan." }

    const { data: raw, error } = await supabase.rpc("reconcile_import", {
      p_import_batch_id: batchId,
      p_create_legacy: input.create_legacy === true,
    })
    if (error) {
      return { ok: false, message: "Data tersimpan, tapi pencocokan gagal. Tekan Cocokkan ulang." }
    }

    const [{ data: after }, { data: issues }] = await Promise.all([
      supabase.from("import_batches").select("rows_total").eq("id", batchId).single(),
      supabase.from("recon_issues").select("type").gte("created_at", batch.created_at),
    ])
    const counts: Partial<Record<ReconType, number>> = {}
    for (const i of issues ?? []) counts[i.type] = (counts[i.type] ?? 0) + 1

    for (const p of [
      "/admin/impor",
      "/admin/rekonsiliasi",
      "/admin/modem",
      "/admin/dashboard",
      "/admin/pelanggan",
      "/admin/peta",
      "/sales/pelanggan",
    ]) {
      revalidatePath(p)
    }
    const result = parseReconcile(raw)
    return { ok: true, data: { total: after?.rows_total ?? 0, issues: counts, ...result } }
  } catch (e) {
    return fromUnknownError(e)
  }
}
