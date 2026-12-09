import { z } from "zod"

export const resolveIssueSchema = z.object({
  id: z.number().int().positive(),
  note: z.string().trim().min(5, "Tulis catatan minimal 5 karakter.").max(500, "Catatan maksimal 500 karakter."),
  apply: z.boolean(),
})

export type ResolveIssueInput = z.input<typeof resolveIssueSchema>
