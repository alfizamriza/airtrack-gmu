"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { SN_PATTERN, isValidImei, normalizeCode, normalizeSn } from "@/lib/imei"
import {
  batchSchema,
  importSchema,
  receiveSchema,
  type BatchInput,
  type ImportInput,
  type ReceiveInput,
} from "@/lib/validations/po"

// Pesan error dari RPC receive_device (raise exception) sudah dalam Bahasa Indonesia.
// Tambahkan langkah perbaikan sesuai DESIGN.md 8.
function rpcMessage(raw: string): string {
  if (/sudah terdaftar/.test(raw)) return `${raw}. Cek di Data Modem.`
  if (/tidak valid/.test(raw)) return `${raw}. Periksa lagi angkanya.`
  if (/sudah ditutup/.test(raw)) return `${raw}. Buka batch lain untuk scan.`
  if (/Hanya admin/.test(raw)) return "Akses ditolak. Hanya admin yang bisa scan modem masuk."
  return raw || "Modem gagal disimpan. Coba lagi."
}

// F-05: buat batch PO
export async function createBatch(input: BatchInput): Promise<ActionResult<{ id: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = batchSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("stock_batches")
      .insert({
        po_number: v.po_number,
        received_at: v.received_at,
        // Kolom wajib di database, tapi jumlah diharapkan tidak dipakai lagi di aplikasi
        qty_expected: 0,
        note: v.note || null,
        created_by: me.id,
      })
      .select("id")
      .single()
    if (error) return { ok: false, message: "Batch gagal dibuat. Coba lagi." }
    revalidatePath("/admin/po")
    return { ok: true, message: `Batch PO ${v.po_number} dibuat.`, data: { id: data.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type ReceivedDevice = { id: number; sn: string; imei: string | null }

// F-06, F-07, F-10: satu modem masuk lewat RPC receive_device (status jadi gudang)
// Tidak memanggil revalidatePath per scan supaya respons tetap cepat (NF-03);
// progres di halaman scan dihitung di client.
export async function receiveDevice(input: ReceiveInput): Promise<ActionResult<ReceivedDevice>> {
  try {
    await assertAdmin()
    const parsed = receiveSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { batch_id, material_id, sn, imei } = parsed.data

    const supabase = await createClient()
    const { data, error } = await supabase.rpc("receive_device", {
      p_batch_id: batch_id,
      p_sn: sn,
      // Tipe hasil generate menandai p_imei wajib string, tapi fungsi SQL menerima null
      // (IMEI opsional). Cast ini hanya untuk tipe.
      p_imei: (imei || null) as string,
      p_material_id: material_id,
    })
    if (error) return { ok: false, message: rpcMessage(error.message) }
    return { ok: true, data: { id: data, sn, imei: imei || null } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type ImportRowResult = { row: number; sn: string; ok: boolean; message?: string }

// F-08: impor Excel. Panggil receive_device per baris, lalu kembalikan ringkasan.
export async function importDevices(
  input: ImportInput
): Promise<ActionResult<{ results: ImportRowResult[]; success: number; failed: number }>> {
  try {
    await assertAdmin()
    const parsed = importSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { batch_id, material_id, rows } = parsed.data
    const supabase = await createClient()

    const results: ImportRowResult[] = []
    const seen = new Set<string>()

    // Berurutan supaya pengecekan SN/IMEI dobel di database konsisten
    for (const [i, raw] of rows.entries()) {
      const rowNo = i + 2 // baris 1 = header di Excel
      const sn = normalizeSn(raw.sn)
      const imei = normalizeCode(raw.imei)

      if (!SN_PATTERN.test(sn)) {
        results.push({ row: rowNo, sn, ok: false, message: "SN kosong atau formatnya tidak valid" })
        continue
      }
      if (imei && !isValidImei(imei)) {
        results.push({ row: rowNo, sn, ok: false, message: `IMEI ${imei} tidak valid (harus 15 digit dan lolos cek Luhn)` })
        continue
      }
      if (seen.has(sn)) {
        results.push({ row: rowNo, sn, ok: false, message: "SN dobel di dalam file" })
        continue
      }
      seen.add(sn)

      const { error } = await supabase.rpc("receive_device", {
        p_batch_id: batch_id,
        p_sn: sn,
        p_imei: (imei || null) as string,
        p_material_id: material_id,
      })
      results.push(error ? { row: rowNo, sn, ok: false, message: error.message } : { row: rowNo, sn, ok: true })
      // Batch ditutup di tengah impor: hentikan, sisanya pasti gagal
      if (error && /sudah ditutup/.test(error.message)) break
    }

    const success = results.filter((r) => r.ok).length
    revalidatePath(`/admin/po/${batch_id}`)
    revalidatePath("/admin/po")
    return {
      ok: true,
      message: `${success} modem masuk${results.length - success ? `, ${results.length - success} gagal` : ""}.`,
      data: { results, success, failed: results.length - success },
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-09: tutup batch (status selesai)
export async function closeBatch(input: { id: number }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const id = Number(input.id)
    if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Batch tidak valid." }
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("stock_batches")
      .update({ status: "selesai" })
      .eq("id", id)
      .eq("status", "terbuka")
      .select("id")
    if (error) return { ok: false, message: "Batch gagal ditutup. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Batch sudah ditutup sebelumnya." }
    revalidatePath(`/admin/po/${id}`)
    revalidatePath("/admin/po")
    return { ok: true, message: "Batch ditutup. Modem di batch ini tidak bisa ditambah lagi." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
