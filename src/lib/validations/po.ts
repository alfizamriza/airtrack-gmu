import { z } from "zod"
import { SN_PATTERN, isValidImei, normalizeCode, normalizeSn } from "@/lib/imei"

export const batchSchema = z.object({
  po_number: z.string().trim().min(1, "Nomor PO wajib diisi.").max(60, "Nomor PO terlalu panjang."),
  received_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal terima."),
  qty_expected: z.coerce
    .number({ error: "Isi jumlah modem yang diharapkan." })
    .int("Jumlah berupa angka bulat.")
    .min(1, "Jumlah minimal 1.")
    .max(100000, "Jumlah terlalu besar."),
  note: z.string().trim().max(500, "Catatan terlalu panjang."),
})

export const snField = z
  .string()
  .transform(normalizeSn)
  .refine((v) => v.length > 0, "SN kosong. Scan atau ketik SN.")
  .refine(
    (v) => v.length === 0 || SN_PATTERN.test(v),
    "SN hanya berisi huruf, angka, atau tanda hubung (4–40 karakter)."
  )

export const imeiField = z
  .string()
  .transform(normalizeCode)
  .refine((v) => v === "" || isValidImei(v), "IMEI harus 15 digit dan lolos cek Luhn. Periksa lagi angkanya.")

export const receiveSchema = z.object({
  batch_id: z.coerce.number().int().positive(),
  material_id: z.coerce.number({ error: "Pilih material." }).int().positive("Pilih material."),
  sn: snField,
  imei: imeiField,
})

export const importSchema = z.object({
  batch_id: z.coerce.number().int().positive(),
  material_id: z.coerce.number({ error: "Pilih material." }).int().positive("Pilih material."),
  rows: z
    .array(z.object({ sn: z.string(), imei: z.string() }))
    .min(1, "File tidak berisi baris data.")
    .max(2000, "Maksimal 2.000 baris per impor. Pecah file menjadi beberapa bagian."),
})

export type BatchInput = z.input<typeof batchSchema>
export type ReceiveInput = z.input<typeof receiveSchema>
export type ImportInput = z.input<typeof importSchema>
