import "server-only"
import { createHmac } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"

// Keluhan dari pelanggan lewat /lapor. Semua akses data lewat server (secret key),
// tidak ada fungsi atau tabel yang dibuka untuk anon.

// Folder foto per pelanggan: berbentuk UUID supaya lolos PHOTO_PATH_PATTERN, diturunkan
// dari id penjualan + secret key sehingga tidak bisa ditebak dari luar. Admin bisa
// melihatnya (policy storage "lihat foto sendiri atau admin").
export function customerPhotoFolder(fieldSaleId: number): string {
  const hex = createHmac("sha256", process.env.SUPABASE_SECRET_KEY!)
    .update(`lapor-pelanggan:${fieldSaleId}`)
    .digest("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

// "SITI AMINAH" -> "S*** A***": cukup untuk memastikan modemnya benar tanpa membuka data
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => `${w.charAt(0).toUpperCase()}***`)
    .join(" ")
}

export type ReportCustomer = {
  fieldSaleId: number
  deviceId: number
  maskedName: string
  areaName: string | null
}

// Pelanggan aktif GMU pemilik SN (null = bukan pelanggan GMU)
export async function findCustomerBySn(sn: string): Promise<ReportCustomer | null> {
  const admin = createAdminClient()
  const { data: device } = await admin.from("devices").select("id").eq("serial_number", sn).maybeSingle()
  if (!device) return null
  const { data: fs } = await admin
    .from("field_sales")
    .select("id, device_id, customer_name, area:areas(name)")
    .eq("device_id", device.id)
    .eq("sale_status", "aktif")
    .maybeSingle()
  if (!fs) return null
  return {
    fieldSaleId: fs.id,
    deviceId: fs.device_id,
    maskedName: maskName(fs.customer_name),
    areaName: fs.area?.name ?? null,
  }
}
