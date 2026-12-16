"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { DEVICE_STATUS_LABEL, isDeviceStatus } from "@/lib/device-status"
import { cancelSaleSchema, damagedSchema, type CancelSaleInput, type DamagedInput } from "@/lib/validations/device"
import {
  inspectReturnSchema,
  recordPickupSchema,
  type InspectReturnInput,
  type RecordPickupInput,
} from "@/lib/validations/pickup"

function readableStatus(raw: string): string {
  return raw.replace(/berstatus (\w+)/, (m, s: string) =>
    isDeviceStatus(s) ? `berstatus ${DEVICE_STATUS_LABEL[s]}` : m
  )
}

function revalidateDevice(sn: string) {
  revalidatePath(`/admin/modem/${encodeURIComponent(sn)}`)
  revalidatePath("/admin/modem")
  revalidatePath("/admin/distribusi")
  revalidatePath("/admin/dashboard")
}

// F-15: tandai rusak dengan alasan + foto (RPC mark_damaged).
// Foto sudah diunggah dari browser; path dicek milik admin ini.
export async function markDamaged(input: DamagedInput): Promise<ActionResult> {
  try {
    const me = await assertAdmin()
    const parsed = damagedSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sn, reason, photo_path } = parsed.data
    if (!photo_path.startsWith(`${me.id}/`)) return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }

    const supabase = await createClient()
    const { error } = await supabase.rpc("mark_damaged", { p_sn: sn, p_reason: reason, p_photo_path: photo_path })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa menandai rusak." }
      if (/tidak bisa ditandai rusak/.test(raw)) return { ok: false, message: `${raw}. Muat ulang halaman.` }
      if (/wajib|tidak valid|tidak ditemukan/.test(raw)) return { ok: false, message: `${raw}.` }
      return { ok: false, message: "Modem gagal ditandai rusak. Coba lagi; foto tidak perlu diambil ulang." }
    }

    revalidateDevice(sn)
    return { ok: true, message: `SN ${sn} ditandai rusak.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Batal jual: modem kembali Dibawa sales penjual (RPC cancel_sale)
export async function cancelSale(input: CancelSaleInput & { sn: string }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = cancelSaleSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, reason } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("cancel_sale", { p_field_sale_id: id, p_reason: reason })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw))
        return { ok: false, message: "Akses ditolak. Hanya admin yang bisa membatalkan penjualan." }
      if (/sudah dibatalkan|tidak bisa dibatalkan/.test(raw))
        return { ok: false, message: `${raw}. Muat ulang halaman.` }
      return { ok: false, message: "Penjualan gagal dibatalkan. Coba lagi." }
    }

    revalidateDevice(String(input.sn))
    return { ok: true, message: "Penjualan dibatalkan. Modem kembali dipegang sales penjual." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Admin mencatat modem yang sudah ditarik tanpa lewat sales (RPC admin_record_pickup).
// Modem jadi retur_pelanggan; langkah berikutnya Cek fisik.
export async function recordPickupByAdmin(input: RecordPickupInput): Promise<ActionResult> {
  try {
    const me = await assertAdmin()
    const parsed = recordPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sn, picked_on, note, photo_path } = parsed.data
    if (photo_path && !photo_path.startsWith(`${me.id}/`)) {
      return { ok: false, message: "Foto tidak valid. Pilih ulang foto." }
    }

    const supabase = await createClient()
    const { error } = await supabase.rpc("admin_record_pickup", {
      p_sn: sn,
      p_picked_on: picked_on,
      p_note: note,
      p_photo_path: photo_path || undefined,
    })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin." }
      if (/masa depan/.test(raw))
        return { ok: false, fieldErrors: { picked_on: ["Tanggal tidak boleh di masa depan."] } }
      if (/bukan di pelanggan|tidak punya pelanggan|tidak ditemukan/.test(raw)) {
        return { ok: false, message: `${raw}. Muat ulang halaman.` }
      }
      return { ok: false, message: "Penarikan gagal dicatat. Coba lagi; foto tidak perlu dipilih ulang." }
    }

    revalidateDevice(sn)
    revalidatePath("/admin/penarikan")
    revalidatePath("/admin/pelanggan")
    revalidatePath("/admin/peta")
    return { ok: true, message: `SN ${sn} dicatat sudah ditarik. Lanjutkan dengan Cek fisik.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-54: cek fisik modem retur pelanggan (RPC inspect_returned_device).
// Layak: kembali ke gudang. Tidak layak: rusak. Penjualan aktif pelanggan lama ikut ditutup.
export async function inspectReturnedDevice(input: InspectReturnInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = inspectReturnSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sn, is_ok, note } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("inspect_returned_device", {
      p_sn: sn,
      p_is_ok: is_ok,
      p_note: note || undefined,
    })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa cek fisik." }
      if (/bukan retur_pelanggan|tidak ditemukan/.test(raw))
        return { ok: false, message: `${raw}. Muat ulang halaman.` }
      return { ok: false, message: "Hasil cek fisik gagal disimpan. Coba lagi." }
    }

    revalidateDevice(sn)
    revalidatePath("/admin/penarikan")
    return { ok: true, message: is_ok ? `SN ${sn} layak, kembali ke gudang.` : `SN ${sn} ditandai rusak.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}
