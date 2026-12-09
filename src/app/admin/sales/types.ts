import type { Tables } from "@/types/database"

export type AccountRow = Pick<
  Tables<"profiles">,
  | "id"
  | "full_name"
  | "role"
  | "sales_agent_code"
  | "phone"
  | "area_id"
  | "asm_id"
  | "is_active"
  | "must_change_password"
> & {
  // Email login dari Supabase Auth (null kalau gagal dibaca)
  email: string | null
  area_name: string | null
  asm_label: string | null
  modem_dipegang: number
}

export type RefOption = { value: string; label: string }

export type TeamImportResult = {
  // Hanya dikirim sekali ke admin; tidak disimpan di mana pun
  password: string | null
  created: { name: string; email: string }[]
  skipped: { name: string; reason: string }[]
}
