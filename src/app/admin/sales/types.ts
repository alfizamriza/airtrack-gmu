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
  area_name: string | null
  asm_label: string | null
  modem_dipegang: number
}

export type RefOption = { value: string; label: string }
