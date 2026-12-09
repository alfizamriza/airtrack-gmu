import { z } from "zod"

const id = z.number().int().positive()

export const contactSchema = z.object({
  id,
  channel: z.enum(["wa", "telepon"]),
})

// F-39: catat hasil follow-up
export const recordFollowupSchema = z
  .object({
    id,
    result: z.enum(["respon", "tidak_respon", "sudah_bisa", "belum_bisa"], { error: "Pilih hasil follow-up." }),
    channel: z.enum(["wa", "telepon", "kunjungan"], { error: "Pilih cara menghubungi." }),
    notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
    rating: z
      .string()
      .optional()
      .default("")
      .refine((v) => v === "" || /^[1-5]$/.test(v), "Rating 1 sampai 5."),
    next_date: z
      .string()
      .optional()
      .default("")
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Tanggal tidak valid."),
    will_renew: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.will_renew && v.result !== "respon") {
      ctx.addIssue({ code: "custom", path: ["will_renew"], message: "Mau perpanjang hanya jika pelanggan merespon." })
    }
  })

export type ContactInput = z.input<typeof contactSchema>
export type RecordFollowupInput = z.input<typeof recordFollowupSchema>
