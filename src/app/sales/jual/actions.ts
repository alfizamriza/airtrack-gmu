"use server"

import { revalidatePath } from "next/cache"
import { assertSales } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { DEVICE_STATUS_LABEL } from "@/lib/device-status"
import { snField } from "@/lib/validations/po"
import { sellSchema, type SellInput } from "@/lib/validations/sale"

export type SellableDevice = { sn: string; material: string | null }

// F-18: cek SN sebelum mengisi form. Hanya modem Dibawa yang dipegang sales ini.
// RLS devices untuk sales: modem yang dipegang, sudah dijualnya, atau transfer masuk.
export async function checkSellSn(input: { code: string }): Promise<ActionResult<SellableDevice>> {
  try {
    const me = await assertSales()
    const parsed = snField.safeParse(input.code)
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
    const code = parsed.data

    const supabase = await createClient()
    // code hanya huruf, angka, tanda hubung (snField): aman untuk .or()
    const { data, error } = await supabase
      .from("devices")
      .select("id, serial_number, status, holder_id, material:materials(name)")
      .or(`serial_number.eq.${code},imei.eq.${code}`)
      .limit(2)
    if (error) return { ok: false, message: "SN gagal dicek. Periksa sinyal, lalu coba lagi." }

    const device = data.find((d) => d.serial_number === code) ?? data[0]
    if (!device) {
      return {
        ok: false,
        message: `SN ${code} tidak ada di daftar modem Anda. Modem milik sales lain atau yang belum diserahkan ke Anda tidak bisa dijual.`,
      }
    }
    if (device.status !== "dibawa" || device.holder_id !== me.id) {
      return {
        ok: false,
        message: `SN ${device.serial_number} berstatus ${DEVICE_STATUS_LABEL[device.status]}, bukan modem yang sedang Anda pegang. Tidak bisa dijual.`,
      }
    }

    const { data: pending } = await supabase
      .from("device_requests")
      .select("type")
      .eq("device_id", device.id)
      .eq("status", "menunggu")
      .maybeSingle()
    if (pending) {
      return {
        ok: false,
        message: `SN ${device.serial_number} sedang diajukan ${pending.type === "transfer" ? "transfer" : "retur"}. Batalkan dulu di menu Modem, lalu scan lagi.`,
      }
    }

    return { ok: true, data: { sn: device.serial_number, material: device.material?.name ?? null } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

export type SellError = "sn" | "location" | "photo" | "other"

// F-22: simpan penjualan lewat RPC sell_device (satu transaksi: field_sales,
// status terjual, riwayat, jadwal follow-up H+1 dan H+7).
export async function sellDevice(input: SellInput): Promise<ActionResult<{ id: number }> & { step?: SellError }> {
  try {
    const me = await assertSales()
    const parsed = sellSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    if (!v.photo_house_path.startsWith(`${me.id}/`) || !v.photo_device_path.startsWith(`${me.id}/`)) {
      return { ok: false, step: "photo", message: "Foto tidak valid. Ambil ulang kedua foto." }
    }

    const supabase = await createClient()
    const { data, error } = await supabase.rpc("sell_device", {
      p_sn: v.sn,
      p_plan_id: v.plan_id,
      p_ownership: v.ownership_type,
      p_customer_name: v.customer_name,
      p_customer_phone: v.customer_phone,
      // Tipe hasil generate menandai kolom ini wajib, tapi fungsi SQL menerima null
      p_nik_last4: (v.nik_last4 || null) as string,
      p_address: v.address,
      p_village: v.village,
      p_area_id: v.area_id,
      p_lat: v.lat,
      p_lng: v.lng,
      p_gps_accuracy: v.gps_accuracy as number,
      p_location_manual: v.location_manual,
      p_photo_house_path: v.photo_house_path,
      p_photo_device_path: v.photo_device_path,
      // AGEN di laporan = rekrutan agen (agent_recruits), bukan kanal jual.
      // Draf lama atau antrean offline yang masih berisi "agen" tetap disimpan sebagai langsung.
      p_sale_channel: "act",
    })
    if (error) {
      const raw = error.message
      if (/tidak bisa dijual|tidak ditemukan/.test(raw)) {
        // Kiriman ulang (antrean offline / respons terputus) yang ternyata sudah tersimpan:
        // anggap berhasil kalau modem ini sudah terjual oleh sales yang sama ke pelanggan yang sama
        const { data: saved } = await supabase
          .from("field_sales")
          .select("id, customer_name, customer_phone, device:devices!field_sales_device_id_fkey!inner(serial_number)")
          .eq("sales_id", me.id)
          .eq("sale_status", "aktif")
          .eq("device.serial_number", v.sn)
          .order("id", { ascending: false })
          .limit(1)
          .maybeSingle()
        if (saved && saved.customer_name === v.customer_name && saved.customer_phone === v.customer_phone) {
          return { ok: true, message: "Penjualan ini sudah tersimpan sebelumnya.", data: { id: saved.id } }
        }
        return {
          ok: false,
          step: "sn",
          message:
            "Modem ini sudah tidak Anda pegang (mungkin sudah dijual, ditransfer, atau diretur). Scan modem lain.",
        }
      }
      if (/Akurasi GPS/.test(raw)) return { ok: false, step: "location", message: `${raw}.` }
      if (/Foto/.test(raw)) return { ok: false, step: "photo", message: `${raw}.` }
      if (/tidak aktif/.test(raw)) return { ok: false, message: "Akun Anda tidak aktif. Hubungi admin." }
      if (/nik_last4/.test(raw)) return { ok: false, message: "NIK harus 4 angka. Periksa data pelanggan." }
      return { ok: false, message: "Penjualan gagal disimpan. Data dan foto tetap tersimpan, tekan Kirim ulang." }
    }

    revalidatePath("/sales/beranda")
    revalidatePath("/sales/modem")
    revalidatePath("/sales/pelanggan")
    revalidatePath("/admin/modem")
    revalidatePath("/admin/dashboard")
    return { ok: true, data: { id: data } }
  } catch (e) {
    return fromUnknownError(e)
  }
}
