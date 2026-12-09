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

// Pelanggan lama (dibuat dari laporan pembayaran): HP, alamat, GPS, dan foto bisa kosong
// sampai dilengkapi sales pemilik atau admin.
type CompletenessFields = {
  is_legacy: boolean
  customer_phone: string | null
  address: string | null
  lat: number | null
  lng: number | null
  photo_house_path: string | null
  photo_device_path: string | null
}

export function isIncomplete(fs: CompletenessFields): boolean {
  return (
    fs.is_legacy &&
    (!fs.customer_phone ||
      !fs.address ||
      fs.lat == null ||
      fs.lng == null ||
      !fs.photo_house_path ||
      !fs.photo_device_path)
  )
}

export const INCOMPLETE_LABEL = "Data belum lengkap"
export const NO_SALES_LABEL = "Belum ada sales"

// "Jl. Mawar 3, Lampineung" ; alamat kosong (pelanggan lama) jadi "-"
export function joinAddress(address: string | null | undefined, village?: string | null): string {
  return (
    [address, village]
      .map((v) => (v ?? "").trim())
      .filter(Boolean)
      .join(", ") || "-"
  )
}
