import { z } from "zod"
import { PHOTO_PATH_PATTERN } from "@/lib/validations/device"
import { snField } from "@/lib/validations/po"
import { CPE_LIGHTS } from "@/lib/customer"
import { normalizePhone } from "@/lib/validations/sale"

const id = z.number().int().positive()
const CATEGORIES = ["wifi_tidak_konek", "sinyal_lemah", "lambat", "modem_rusak", "lainnya"] as const
const STATUSES = ["baru", "ditangani", "menunggu_konfirmasi", "selesai"] as const

const optionalPhoto = z
  .string()
  .optional()
  .default("")
  .refine((v) => v === "" || PHOTO_PATH_PATTERN.test(v), "Foto belum terunggah.")

const optionalNote = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`).optional().default("")

// Angka opsional dari input teks ("12,5" atau "12.5"). Hasil: number atau null.
const optionalNumber = (label: string, max: number, integer = false) =>
  z
    .string()
    .optional()
    .default("")
    .transform((v) => v.trim().replace(",", "."))
    .refine(
      (v) => v === "" || (integer ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(v),
      integer ? `${label} berupa angka bulat.` : `${label} berupa angka, contoh 12,5.`
    )
    .refine((v) => v === "" || Number(v) <= max, `${label} maksimal ${max}.`)
    .transform((v) => (v === "" ? null : Number(v)))

// F-41: tiket keluhan baru (sales untuk pelanggannya, atau admin), plus data eskalasi ke MyRepublic
export const createTicketSchema = z.object({
  field_sale_id: z.number({ error: "Pilih pelanggan dulu." }).int().positive("Pilih pelanggan dulu."),
  category: z.enum(CATEGORIES, { error: "Pilih jenis keluhan." }),
  description: z
    .string()
    .trim()
    .min(5, "Ceritakan keluhannya minimal 5 karakter.")
    .max(1000, "Deskripsi maksimal 1000 karakter."),
  photo_path: optionalPhoto,
  cpe_lights: z.array(z.enum(CPE_LIGHTS)).max(CPE_LIGHTS.length).optional().default([]),
  cpe_light_other: optionalNote(100),
  cpe_light_photo_path: optionalPhoto,
  speedtest_note: optionalNote(500),
  speedtest_download_mbps: optionalNumber("Download", 10000),
  speedtest_upload_mbps: optionalNumber("Upload", 10000),
  speedtest_ping_ms: optionalNumber("Ping", 100000, true),
  speedtest_photo_path: optionalPhoto,
  webgui_note: optionalNote(500),
  webgui_photo_path: optionalPhoto,
})

// Screenshot speedtest wajib untuk keluhan lambat (sales dan pelanggan)
function requireSpeedtestForSlow(
  v: { category: (typeof CATEGORIES)[number]; speedtest_photo_path: string },
  ctx: z.RefinementCtx
) {
  if (v.category === "lambat" && !v.speedtest_photo_path) {
    ctx.addIssue({
      code: "custom",
      path: ["speedtest_photo_path"],
      message: "Screenshot speedtest wajib untuk keluhan lambat.",
    })
  }
}

export const salesTicketSchema = createTicketSchema.superRefine(requireSpeedtestForSlow)

// Dari pelanggan (/lapor): pelanggan dikenali lewat SN modem, bukan id penjualan
export const customerTicketSchema = createTicketSchema
  .omit({ field_sale_id: true })
  .extend({
    sn: snField,
    reporter_name: z.string().trim().min(2, "Tulis nama Anda.").max(100, "Nama terlalu panjang."),
    reporter_phone: z
      .string()
      .transform(normalizePhone)
      .refine((v) => /^08\d{8,12}$/.test(v), "Nomor HP/WA tidak valid. Contoh: 081234567890."),
    // Jebakan bot: kolom tersembunyi harus kosong
    website: z.string().max(0).optional().default(""),
  })
  .superRefine(requireSpeedtestForSlow)

export const customerLookupSchema = z.object({ sn: snField })

// F-42: admin mengubah status. Selesai hanya lewat konfirmasi pelanggan.
export const ticketStatusSchema = z.object({
  id,
  from: z.enum(STATUSES),
  to: z.enum(["ditangani", "menunggu_konfirmasi"]),
  admin_note: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
})

// F-44: admin mencatat konfirmasi pelanggan
export const ticketConfirmSchema = z.object({
  id,
  result: z.enum(["sudah_bisa", "belum_bisa"], { error: "Pilih hasil konfirmasi." }),
  channel: z.enum(["wa", "telepon", "kunjungan"]),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
})

// F-45: tukar unit
export const swapDeviceSchema = z.object({
  ticket_id: id,
  new_sn: snField,
  note: z.string().trim().min(5, "Tulis alasan minimal 5 karakter.").max(300, "Alasan maksimal 300 karakter."),
  photo_path: z.string().regex(PHOTO_PATH_PATTERN, "Ambil foto modem baru dulu."),
})

export type CreateTicketInput = z.input<typeof createTicketSchema>
export type CustomerTicketInput = z.input<typeof customerTicketSchema>
export type TicketStatusInput = z.input<typeof ticketStatusSchema>
export type TicketConfirmInput = z.input<typeof ticketConfirmSchema>
export type SwapDeviceInput = z.input<typeof swapDeviceSchema>
