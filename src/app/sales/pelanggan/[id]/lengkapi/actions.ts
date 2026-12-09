"use server"

import { revalidatePath } from "next/cache"
import { AuthError, getCurrentProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { completeCustomerSchema, type CompleteCustomerInput } from "@/lib/validations/customer"
import type { TablesUpdate } from "@/types/database"

const DEFAULT_MAX_ACCURACY = 50

// Lengkapi data pelanggan lama: dipakai sales pemilik (/sales/pelanggan/[id]/lengkapi)
// dan admin (/admin/pelanggan/[id]/lengkapi). Isian kosong tidak menghapus data yang sudah ada.
// RLS + guard_field_sales_update: sales hanya pelanggannya, tanpa batas 24 jam untuk legacy.
export async function completeCustomer(input: CompleteCustomerInput): Promise<ActionResult> {
  try {
    const me = await getCurrentProfile()
    if (!me || !me.is_active) throw new AuthError("Sesi berakhir. Masuk lagi.")
    if (me.must_change_password) throw new AuthError("Ganti password dulu sebelum melanjutkan.")

    const parsed = completeCustomerSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const supabase = await createClient()

    const { data: fs } = await supabase
      .from("field_sales")
      .select("id, sales_id, is_legacy, sale_status")
      .eq("id", v.id)
      .maybeSingle()
    if (!fs || fs.sale_status !== "aktif")
      return { ok: false, message: "Pelanggan tidak ditemukan. Muat ulang halaman." }
    if (!fs.is_legacy) return { ok: false, message: "Hanya data pelanggan lama yang bisa dilengkapi di sini." }
    if (me.role === "sales" && fs.sales_id !== me.id) {
      return { ok: false, message: "Pelanggan ini bukan milik Anda." }
    }

    if (v.sales_id && me.role !== "admin") {
      return { ok: false, message: "Hanya admin yang bisa mengganti sales pelanggan." }
    }
    let salesName: string | null = null
    if (v.sales_id && v.sales_id !== fs.sales_id) {
      const { data: target } = await supabase
        .from("profiles")
        .select("full_name, role, is_active")
        .eq("id", v.sales_id)
        .maybeSingle()
      if (!target || target.role !== "sales" || !target.is_active) {
        return { ok: false, fieldErrors: { sales_id: ["Pilih akun sales yang aktif."] } }
      }
      salesName = target.full_name
    }

    const photos = [v.photo_house_path, v.photo_device_path].filter(Boolean)
    if (photos.some((p) => !p.startsWith(`${me.id}/`))) {
      return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }
    }

    if (v.location && !v.location.location_manual) {
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "gps_max_accuracy_m")
        .maybeSingle()
      const parsedMax = Number.parseInt(setting?.value ?? "", 10)
      const maxAccuracy = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : DEFAULT_MAX_ACCURACY
      if (v.location.gps_accuracy == null || v.location.gps_accuracy > maxAccuracy) {
        return {
          ok: false,
          message: `Akurasi GPS lebih dari ${maxAccuracy} m. Tunggu sebentar, Ambil ulang, atau geser penanda ke rumah pelanggan.`,
        }
      }
    }

    const values: TablesUpdate<"field_sales"> = { customer_name: v.customer_name }
    if (v.customer_phone) values.customer_phone = v.customer_phone
    if (v.address) values.address = v.address
    if (v.village) values.village = v.village
    if (v.location) {
      values.lat = v.location.lat
      values.lng = v.location.lng
      values.gps_accuracy_m = v.location.gps_accuracy
      values.location_manual = v.location.location_manual
    }
    if (v.photo_house_path) values.photo_house_path = v.photo_house_path
    if (v.photo_device_path) values.photo_device_path = v.photo_device_path
    // Trigger field_sales_reassign mencatat riwayat dan memindahkan follow-up terjadwal
    if (salesName) values.sales_id = v.sales_id

    const { data, error } = await supabase.from("field_sales").update(values).eq("id", fs.id).select("id").maybeSingle()
    if (error || !data) return { ok: false, message: "Data gagal disimpan. Coba lagi; foto tidak perlu diambil ulang." }

    for (const p of [
      `/sales/pelanggan/${fs.id}`,
      "/sales/pelanggan",
      `/admin/pelanggan/${fs.id}`,
      "/admin/pelanggan",
      "/admin/peta",
      "/admin/dashboard",
    ]) {
      revalidatePath(p)
    }
    return {
      ok: true,
      message: salesName ? `Data pelanggan disimpan, dipegang ${salesName}.` : "Data pelanggan disimpan.",
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}
