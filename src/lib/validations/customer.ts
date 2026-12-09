import { z } from "zod"
import { PHOTO_PATH_PATTERN } from "@/lib/validations/device"
import { locationSchema, normalizePhone } from "@/lib/validations/sale"

// F-57: pindahkan pelanggan ke sales lain
export const reassignSchema = z.object({
  id: z.number().int().positive(),
  sales_id: z.guid({ error: "Pilih sales tujuan." }),
})

export type ReassignInput = z.input<typeof reassignSchema>

// Pelanggan lama: lengkapi data (sales pemilik atau admin). Isian kosong = tidak diubah.
const optionalPath = z
  .string()
  .refine((v) => v === "" || PHOTO_PATH_PATTERN.test(v), "Foto belum terunggah. Ambil ulang foto.")

export const completeCustomerSchema = z.object({
  id: z.number().int().positive(),
  customer_name: z.string().trim().min(3, "Tulis nama lengkap (minimal 3 huruf).").max(100, "Nama terlalu panjang."),
  customer_phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => v === "" || /^08\d{8,12}$/.test(v), "Nomor HP/WA tidak valid. Contoh: 081234567890."),
  address: z
    .string()
    .trim()
    .refine((v) => v === "" || v.length >= 10, "Tulis alamat lengkap: jalan, nomor, dusun (minimal 10 karakter).")
    .refine((v) => v.length <= 300, "Alamat maksimal 300 karakter."),
  village: z.string().trim().max(100, "Desa/kecamatan terlalu panjang."),
  // null = lokasi tidak diubah
  location: locationSchema.nullable(),
  photo_house_path: optionalPath,
  photo_device_path: optionalPath,
  // Khusus admin: sales pemegang pelanggan. "" = tidak diubah
  sales_id: z
    .union([z.literal(""), z.guid({ error: "Pilih sales." })])
    .optional()
    .default(""),
})

export type CompleteCustomerInput = z.input<typeof completeCustomerSchema>
