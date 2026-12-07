import { z } from "zod"
import { snField } from "@/lib/validations/po"

// Batas satu kali serah terima. handover_devices berjalan dalam satu transaksi.
export const HANDOVER_MAX = 500

export const handoverSchema = z.object({
  sales_id: z.guid("Pilih sales penerima."),
  sns: z
    .array(snField)
    .min(1, "Scan minimal satu SN.")
    .max(HANDOVER_MAX, `Maksimal ${HANDOVER_MAX} SN sekali serah terima.`)
    .refine((list) => new Set(list).size === list.length, "Ada SN dobel di daftar."),
})

export type HandoverInput = z.input<typeof handoverSchema>

export const receiveReturnSchema = z.object({
  code: snField,
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter."),
})

export type ReceiveReturnInput = z.input<typeof receiveReturnSchema>

export const respondTransferSchema = z.object({
  id: z.coerce.number().int().positive(),
  accept: z.boolean(),
})

export type RespondTransferInput = z.input<typeof respondTransferSchema>

const optionalNote = z.string().trim().max(300, "Catatan maksimal 300 karakter.")

// F-13: sales mengajukan transfer
export const requestTransferSchema = z.object({
  sn: snField,
  to_user: z.guid("Pilih sales tujuan."),
  note: optionalNote,
})

// F-14: sales mengajukan retur
export const requestReturnSchema = z.object({
  sn: snField,
  note: optionalNote,
})

export const requestIdSchema = z.object({ id: z.coerce.number().int().positive() })

export type RequestTransferInput = z.input<typeof requestTransferSchema>
export type RequestReturnInput = z.input<typeof requestReturnSchema>
