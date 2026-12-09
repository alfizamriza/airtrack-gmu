import { z } from "zod"
import { normalizePhone } from "@/lib/validations/sale"

const id = z.number().int().positive()

// Sales: catat / ubah calon agen. AGEN di Laporan Performa = agen baru yang
// sudah diverifikasi admin (05 PANDUAN langkah 5).
export const agentRecruitSchema = z.object({
  id: id.optional(),
  agent_name: z.string().trim().min(3, "Tulis nama agen (minimal 3 huruf).").max(100, "Nama terlalu panjang."),
  agent_phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => /^08\d{8,12}$/.test(v), "Nomor HP/WA tidak valid. Contoh: 081234567890."),
  area_id: z.coerce.number({ error: "Pilih area." }).int().positive("Pilih area."),
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter.").optional().default(""),
})

export const deleteAgentRecruitSchema = z.object({ id })

// Admin: verifikasi, tolak, atau kembalikan ke calon
export const reviewAgentRecruitSchema = z.object({
  id,
  status: z.enum(["calon", "terverifikasi", "ditolak"]),
})

export type AgentRecruitInput = z.input<typeof agentRecruitSchema>
export type DeleteAgentRecruitInput = z.input<typeof deleteAgentRecruitSchema>
export type ReviewAgentRecruitInput = z.input<typeof reviewAgentRecruitSchema>
