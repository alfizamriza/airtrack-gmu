import { z } from "zod"
import { PHOTO_PATH_PATTERN } from "@/lib/validations/device"
import { snField } from "@/lib/validations/po"

const id = z.number().int().positive()
const reason = (label: string) =>
  z.string().trim().min(5, `${label} minimal 5 karakter.`).max(300, `${label} maksimal 300 karakter.`)

// Admin: catat modem yang sudah ditarik tanpa lewat sales (tanggal YYYY-MM-DD, foto opsional)
export const recordPickupSchema = z.object({
  sn: snField,
  picked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal tarik."),
  note: reason("Catatan"),
  photo_path: z
    .string()
    .optional()
    .default("")
    .refine((v) => v === "" || PHOTO_PATH_PATTERN.test(v), "Foto belum terunggah."),
})
export type RecordPickupInput = z.input<typeof recordPickupSchema>

// Admin: buat penarikan manual (berhenti langganan, pindah rumah, modem harus diambil)
export const createPickupSchema = z.object({ field_sale_id: id, reason: reason("Alasan") })

// Admin: tugaskan petugas dan tanggal penarikan (status jadi dijadwalkan)
export const schedulePickupSchema = z.object({
  id,
  assigned_to: z.guid({ error: "Pilih petugas." }),
  scheduled_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal penarikan."),
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter.").optional().default(""),
})

// Admin: batalkan penarikan aktif
export const cancelPickupSchema = z.object({ id, note: reason("Alasan") })

// Admin: buka lagi penarikan gagal / batal
export const reopenPickupSchema = z.object({ id })

// Petugas: modem sudah ditarik (SN discan + foto wajib)
export const confirmPickupSchema = z.object({
  id,
  sn: snField,
  photo_path: z.string().regex(PHOTO_PATH_PATTERN, "Ambil foto modem yang ditarik."),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
})

// Petugas: penarikan gagal
export const failPickupSchema = z.object({ id, reason: reason("Alasan") })

// Admin: cek fisik modem retur pelanggan
export const inspectReturnSchema = z
  .object({
    sn: snField,
    is_ok: z.boolean(),
    note: z.string().trim().max(300, "Catatan maksimal 300 karakter.").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (!v.is_ok && v.note.length < 5) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "Tulis kerusakannya minimal 5 karakter." })
    }
  })

export type CreatePickupInput = z.input<typeof createPickupSchema>
export type SchedulePickupInput = z.input<typeof schedulePickupSchema>
export type CancelPickupInput = z.input<typeof cancelPickupSchema>
export type ReopenPickupInput = z.input<typeof reopenPickupSchema>
export type ConfirmPickupInput = z.input<typeof confirmPickupSchema>
export type FailPickupInput = z.input<typeof failPickupSchema>
export type InspectReturnInput = z.input<typeof inspectReturnSchema>
