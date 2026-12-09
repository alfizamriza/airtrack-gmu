import type { Database } from "@/types/database"

type Enums = Database["public"]["Enums"]
export type MatchStatus = Enums["match_status"]
export type OwnershipType = Enums["ownership_type"]
export type SaleStatus = Enums["sale_status"]
export type SaleChannel = Enums["sale_channel"]

type BadgeVariant = "success" | "warning" | "danger" | "neutral" | "tint"

export const MATCH_STATUS_LABEL: Record<MatchStatus, string> = {
  menunggu: "Menunggu cocok",
  cocok: "Cocok laporan",
  beda: "Beda dengan laporan",
}

export const MATCH_STATUS_VARIANT: Record<MatchStatus, BadgeVariant> = {
  menunggu: "warning",
  cocok: "success",
  beda: "danger",
}

export const OWNERSHIP_LABEL: Record<OwnershipType, string> = {
  sewa: "Sewa",
  beli: "Beli",
}

export const SALE_CHANNEL_LABEL: Record<SaleChannel, string> = {
  act: "Langsung (ACT)",
  agen: "Lewat agen",
}

export const SALE_STATUS_LABEL: Record<SaleStatus, string> = {
  aktif: "Aktif",
  dibatalkan: "Dibatalkan",
}
