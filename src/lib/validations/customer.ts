import { z } from "zod"

// F-57: pindahkan pelanggan ke sales lain
export const reassignSchema = z.object({
  id: z.number().int().positive(),
  sales_id: z.guid({ error: "Pilih sales tujuan." }),
})

export type ReassignInput = z.input<typeof reassignSchema>
