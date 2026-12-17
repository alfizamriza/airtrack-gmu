"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { DEVICE_STATUS_LABEL, isDeviceStatus } from "@/lib/device-status"
import { snField } from "@/lib/validations/po"
import {
  handoverSchema,
  moraReturnSchema,
  receiveReturnSchema,
  respondTransferSchema,
  type HandoverInput,
  type MoraReturnInput,
  type ReceiveReturnInput,
  type RespondTransferInput,
} from "@/lib/validations/distribution"

function revalidateDistribution() {
  revalidatePath("/admin/distribusi")
  revalidatePath("/admin/modem")
  revalidatePath("/admin/dashboard")
}

// "berstatus retur_pelanggan" -> "berstatus Retur pelanggan"
function readableStatus(raw: string): string {
  return raw.replace(/berstatus (\w+)/, (m, s: string) => (isDeviceStatus(s) ? `berstatus ${DEVICE_STATUS_LABEL[s]}` : m))
}

// F-11: cek satu SN sebelum masuk daftar serah terima.
// Kode boleh berupa IMEI (15 digit); hasilnya selalu SN modem.
export async function checkHandoverSn(input: { code: string }): Promise<ActionResult<{ sn: string }>> {
  try {
    await assertAdmin()
    const parsed = snField.safeParse(input.code)
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
    const code = parsed.data

    const supabase = await createClient()
    // code hanya berisi huruf, angka, dan tanda hubung (snField), aman untuk filter .or()
    const { data, error } = await supabase
      .from("devices")
      .select("serial_number, imei, status, holder:profiles!devices_holder_id_fkey(full_name)")
      .or(`serial_number.eq.${code},imei.eq.${code}`)
      .limit(2)
    if (error) return { ok: false, message: "SN gagal dicek. Coba lagi." }

    const device = data.find((d) => d.serial_number === code) ?? data[0]
    if (!device) return { ok: false, message: `SN ${code} belum terdaftar. Masukkan dulu lewat Stok Masuk.` }
    if (device.status !== "gudang") {
      const holder = device.holder?.full_name ? `, dipegang ${device.holder.full_name}` : ""
      return {
        ok: false,
        message: `SN ${device.serial_number} berstatus ${DEVICE_STATUS_LABEL[device.status]}${holder}. Hanya modem di gudang yang bisa diserahkan.`,
      }
    }
    return { ok: true, data: { sn: device.serial_number } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-11: serah terima banyak SN ke satu sales lewat RPC handover_devices (satu transaksi).
// Kalau satu SN gagal, tidak ada yang tersimpan; pesan menyebut SN yang bermasalah.
export async function handoverDevices(input: HandoverInput): Promise<ActionResult<{ count: number }>> {
  try {
    await assertAdmin()
    const parsed = handoverSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sales_id, sns } = parsed.data

    const supabase = await createClient()
    const { data, error } = await supabase.rpc("handover_devices", { p_sales_id: sales_id, p_sns: sns })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa serah terima." }
      if (/Sales tujuan/.test(raw)) return { ok: false, message: `${raw}. Pilih sales lain.` }
      if (/^SN /.test(raw)) return { ok: false, message: `${raw}. Hapus SN itu dari daftar, lalu simpan lagi. Belum ada modem yang diserahkan.` }
      return { ok: false, message: "Serah terima gagal. Belum ada modem yang diserahkan. Coba lagi." }
    }

    revalidateDistribution()
    return { ok: true, data: { count: data } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type ReceivedReturn = { sn: string; holder: string; requested: boolean }

// F-14: admin menerima retur dengan scan SN fisik (RPC receive_return).
// Modem tanpa pengajuan retur tetap boleh diterima (sales mengembalikan langsung),
// tapi ditolak kalau modem sedang dalam proses transfer: receive_return menandai
// semua permintaan menunggu sebagai diterima, termasuk transfer.
export async function receiveReturn(input: ReceiveReturnInput): Promise<ActionResult<ReceivedReturn>> {
  try {
    await assertAdmin()
    const parsed = receiveReturnSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { code, note } = parsed.data

    const supabase = await createClient()
    const { data: found, error: findError } = await supabase
      .from("devices")
      .select("id, serial_number, status, holder:profiles!devices_holder_id_fkey(full_name)")
      .or(`serial_number.eq.${code},imei.eq.${code}`)
      .limit(2)
    if (findError) return { ok: false, message: "SN gagal dicek. Coba lagi." }
    const device = found.find((d) => d.serial_number === code) ?? found[0]
    if (!device) return { ok: false, message: `SN ${code} belum terdaftar. Periksa lagi kodenya.` }
    if (device.status !== "dibawa") {
      return {
        ok: false,
        message: `SN ${device.serial_number} berstatus ${DEVICE_STATUS_LABEL[device.status]}. Hanya modem Dibawa sales yang bisa diterima sebagai retur.`,
      }
    }

    const { data: pending } = await supabase
      .from("device_requests")
      .select("type, to_user:profiles!device_requests_to_user_id_fkey(full_name)")
      .eq("device_id", device.id)
      .eq("status", "menunggu")
      .maybeSingle()
    if (pending?.type === "transfer") {
      return {
        ok: false,
        message: `SN ${device.serial_number} sedang menunggu transfer ke ${pending.to_user?.full_name ?? "sales lain"}. Tolak transfernya dulu di tab Transfer.`,
      }
    }

    const { error } = await supabase.rpc("receive_return", {
      p_sn: device.serial_number,
      ...(note ? { p_note: note } : {}),
    })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa menerima retur." }
      return { ok: false, message: /^SN /.test(raw) ? `${raw}.` : "Retur gagal disimpan. Coba lagi." }
    }

    revalidateDistribution()
    return {
      ok: true,
      data: {
        sn: device.serial_number,
        holder: device.holder?.full_name ?? "sales",
        requested: pending?.type === "retur",
      },
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-13: admin menyetujui / menolak transfer atas nama sales tujuan (RPC respond_transfer)
export async function respondTransfer(input: RespondTransferInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = respondTransferSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: "Permintaan tidak valid." }
    const { id, accept } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("respond_transfer", { p_request_id: id, p_accept: accept })
    if (error) {
      if (/sudah diproses/.test(error.message)) {
        return { ok: false, message: "Permintaan ini sudah diproses atau dibatalkan. Muat ulang halaman." }
      }
      if (/sudah berubah/.test(error.message)) {
        return { ok: false, message: "Status atau pemegang modem sudah berubah. Tolak permintaan ini." }
      }
      return { ok: false, message: "Transfer gagal diproses. Coba lagi." }
    }

    revalidateDistribution()
    return { ok: true, message: accept ? "Transfer disetujui. Pemegang modem sudah berganti." : "Transfer ditolak. Modem tetap di sales asal." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type MoraCandidate = { sn: string; status: string; customer: string | null }

// Cek satu SN sebelum masuk daftar pengembalian ke Mora: hanya Retur pelanggan atau Rusak
export async function checkMoraSn(input: { code: string }): Promise<ActionResult<MoraCandidate>> {
  try {
    await assertAdmin()
    const parsed = snField.safeParse(input.code)
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
    const code = parsed.data

    const supabase = await createClient()
    // code hanya berisi huruf, angka, dan tanda hubung (snField), aman untuk filter .or()
    const { data, error } = await supabase
      .from("devices")
      .select("id, serial_number, status")
      .or(`serial_number.eq.${code},imei.eq.${code}`)
      .limit(2)
    if (error) return { ok: false, message: "SN gagal dicek. Coba lagi." }

    const device = data.find((d) => d.serial_number === code) ?? data[0]
    if (!device) return { ok: false, message: `SN ${code} belum terdaftar. Periksa lagi kodenya.` }
    // Gudang hanya kalau masuk lewat cek fisik alur lama (modem dari pelanggan)
    let fromInspect = false
    if (device.status === "gudang") {
      const { data: lastMove } = await supabase
        .from("device_movements")
        .select("type")
        .eq("device_id", device.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle()
      fromInspect = lastMove?.type === "cek_layak"
    }
    if (device.status !== "retur_pelanggan" && device.status !== "rusak" && !fromInspect) {
      return {
        ok: false,
        message: `SN ${device.serial_number} berstatus ${DEVICE_STATUS_LABEL[device.status]}. Hanya modem dari pelanggan (Perlu ke Mora) atau Rusak yang bisa dikembalikan ke Mora.`,
      }
    }

    const { data: sale } = await supabase
      .from("field_sales")
      .select("customer_name")
      .eq("device_id", device.id)
      .eq("sale_status", "aktif")
      .maybeSingle()
    return {
      ok: true,
      data: {
        sn: device.serial_number,
        status: fromInspect ? "Gudang (dari pelanggan, cek fisik lama)" : DEVICE_STATUS_LABEL[device.status],
        customer: sale?.customer_name ?? null,
      },
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Serah terima banyak modem ke kantor Mora (RPC return_to_mora, satu transaksi).
// Kalau satu SN gagal, tidak ada yang tersimpan; pesan menyebut SN yang bermasalah.
export async function returnToMora(input: MoraReturnInput): Promise<ActionResult<{ count: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = moraReturnSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    if (v.photo_path && !v.photo_path.startsWith(`${me.id}/`)) {
      return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }
    }

    const supabase = await createClient()
    const { error } = await supabase.rpc("return_to_mora", {
      p_sns: v.sns,
      p_returned_on: v.returned_on,
      p_receiver: v.receiver,
      ...(v.note ? { p_note: v.note } : {}),
      ...(v.photo_path ? { p_photo_path: v.photo_path } : {}),
    })
    if (error) {
      const raw = readableStatus(error.message)
      if (/Hanya admin/.test(raw)) return { ok: false, message: "Akses ditolak. Hanya admin yang bisa mencatat ini." }
      if (/masa depan/.test(raw)) return { ok: false, fieldErrors: { returned_on: ["Tanggal tidak boleh di masa depan."] } }
      if (/penerima/.test(raw)) return { ok: false, fieldErrors: { receiver: ["Tulis nama penerima di kantor Mora."] } }
      if (/^SN /.test(raw)) {
        return { ok: false, message: `${raw}. Hapus SN itu dari daftar, lalu simpan lagi. Belum ada modem yang tercatat.` }
      }
      return { ok: false, message: "Pengembalian gagal disimpan. Belum ada modem yang tercatat. Coba lagi." }
    }

    revalidateDistribution()
    for (const path of ["/admin/pelanggan", "/admin/peta", "/admin/penarikan"]) revalidatePath(path)
    return { ok: true, data: { count: v.sns.length } }
  } catch (e) {
    return fromUnknownError(e)
  }
}
