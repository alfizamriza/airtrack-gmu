import { z } from "zod"
import { snField } from "@/lib/validations/po"
import { PHOTO_PATH_PATTERN } from "@/lib/validations/device"

// 0812-3456-7890, +62 812..., 62812... -> 081234567890
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")
  if (digits.startsWith("+62")) return "0" + digits.slice(3)
  if (digits.startsWith("62")) return "0" + digits.slice(2)
  return digits.replace(/^\+/, "")
}

// F-19: data pelanggan
export const customerSchema = z.object({
  customer_name: z.string().trim().min(3, "Tulis nama lengkap (minimal 3 huruf).").max(100, "Nama terlalu panjang."),
  customer_phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => /^08\d{8,12}$/.test(v), "Nomor HP/WA tidak valid. Contoh: 081234567890."),
  nik_last4: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}$/.test(v), "Isi 4 digit terakhir NIK, atau kosongkan."),
  address: z
    .string()
    .trim()
    .min(10, "Tulis alamat lengkap: jalan, nomor, dusun (minimal 10 karakter).")
    .max(300, "Alamat maksimal 300 karakter."),
  village: z.string().trim().min(2, "Isi desa/kecamatan.").max(100, "Desa/kecamatan terlalu panjang."),
  area_id: z.coerce.number({ error: "Pilih area." }).int().positive("Pilih area."),
  plan_id: z.coerce.number({ error: "Pilih paket." }).int().positive("Pilih paket."),
  ownership_type: z.enum(["sewa", "beli"], { error: "Pilih sewa atau beli." }),
  // ACT = dijual langsung, AGEN = lewat agen/mitra (laporan performa)
  sale_channel: z.enum(["act", "agen"], { error: "Pilih langsung atau lewat agen." }),
  agent_name: z.string().trim().max(100, "Nama agen maksimal 100 karakter."),
})

// F-20: lokasi
export const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gps_accuracy: z.number().nonnegative().nullable(),
  location_manual: z.boolean(),
})

// F-18 s/d F-22: satu penjualan lengkap
export const sellSchema = customerSchema.extend({
  sn: snField,
  ...locationSchema.shape,
  photo_house_path: z.string().regex(PHOTO_PATH_PATTERN, "Foto rumah belum terunggah."),
  photo_device_path: z.string().regex(PHOTO_PATH_PATTERN, "Foto modem belum terunggah."),
})

export type CustomerInput = z.input<typeof customerSchema>
export type SellInput = z.input<typeof sellSchema>
