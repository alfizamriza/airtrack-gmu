import type { Database } from "@/types/database"

export type ReconType = Database["public"]["Enums"]["recon_type"]
export type ReconStatus = Database["public"]["Enums"]["recon_status"]

export const RECON_TYPES: ReconType[] = ["sn_asing", "belum_diinput", "sales_beda", "belum_di_laporan", "jenis_beda"]

export const RECON_TYPE_LABEL: Record<ReconType, string> = {
  sn_asing: "SN asing",
  belum_diinput: "Belum diinput sales",
  sales_beda: "Sales beda",
  belum_di_laporan: "Belum di laporan",
  jenis_beda: "Sewa/beli beda",
}

export const RECON_TYPE_HINT: Record<ReconType, string> = {
  sn_asing: "SN di laporan tidak ada di data stok.",
  belum_diinput: "SN ada di stok dan laporan, tapi sales belum input penjualannya.",
  sales_beda: "Kode sales di laporan berbeda dengan sales penjual.",
  belum_di_laporan: "Sudah terjual lebih dari batas hari, belum muncul di laporan.",
  jenis_beda: "Sewa/beli yang diinput sales berbeda dengan CPE Status laporan.",
}

export function isReconType(v: string): v is ReconType {
  return (RECON_TYPES as string[]).includes(v)
}
