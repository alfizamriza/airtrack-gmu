import { z } from "zod"
import { snField } from "@/lib/validations/po"

// <user_id>/<prefix>-<uuid>.jpg, hasil uploadFieldPhoto()
export const PHOTO_PATH_PATTERN = /^[0-9a-f-]{36}\/[A-Za-z0-9-]+\.jpg$/

const reason = z
  .string()
  .trim()
  .min(5, "Tulis alasan minimal 5 karakter.")
  .max(300, "Alasan maksimal 300 karakter.")

// F-15: tandai rusak
export const damagedSchema = z.object({
  sn: snField,
  reason,
  photo_path: z.string().regex(PHOTO_PATH_PATTERN, "Ambil foto modem rusak dulu."),
})

// Batal jual (admin)
export const cancelSaleSchema = z.object({
  id: z.coerce.number().int().positive(),
  reason,
})

export type DamagedInput = z.input<typeof damagedSchema>
export type CancelSaleInput = z.input<typeof cancelSaleSchema>
