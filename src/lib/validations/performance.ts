import { z } from "zod"
import { periodField } from "@/lib/validations/report"

export const TARGET_MAX = 10000

// Pengaturan periode laporan performa: hari kerja + target per sales
export const periodSettingsSchema = z.object({
  period: periodField,
  // null = kembali ke default Senin–Jumat
  working_days: z.number().int().min(1, "Hari kerja minimal 1.").max(31, "Hari kerja maksimal 31.").nullable(),
  targets: z
    .array(
      z.object({
        sales_id: z.guid(),
        // null = hapus target (dihitung 0)
        target: z.number().int().min(0, "Target tidak boleh negatif.").max(TARGET_MAX, `Target maksimal ${TARGET_MAX}.`).nullable(),
      })
    )
    .max(500),
})

export const shareLinkCreateSchema = z.object({ period: periodField })
export const shareLinkRevokeSchema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) })

export type PeriodSettingsInput = z.input<typeof periodSettingsSchema>
