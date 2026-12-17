import type { Enums } from "@/types/database"

export type DeviceStatus = Enums<"device_status">
export type MovementType = Enums<"movement_type">

export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  gudang: "Gudang",
  dibawa: "Dibawa sales",
  terjual: "Terjual",
  aktif: "Aktif",
  retur_pelanggan: "Perlu ke Mora",
  rusak: "Rusak",
  dikembalikan_mora: "Sudah di Mora",
}

// Pemetaan warna badge status modem (DESIGN.md 2)
export const DEVICE_STATUS_VARIANT: Record<
  DeviceStatus,
  "neutral" | "tint" | "warning" | "success" | "danger"
> = {
  gudang: "neutral",
  dibawa: "tint",
  terjual: "warning",
  aktif: "success",
  retur_pelanggan: "warning",
  rusak: "danger",
  dikembalikan_mora: "neutral",
}

export const DEVICE_STATUSES = Object.keys(DEVICE_STATUS_LABEL) as DeviceStatus[]

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  masuk: "Masuk gudang",
  keluar: "Serah terima ke sales",
  transfer: "Transfer antar sales",
  retur: "Retur ke gudang",
  terjual: "Terjual ke pelanggan",
  batal_jual: "Penjualan dibatalkan",
  aktif: "Aktif di laporan MyRepublic",
  tarik: "Ditarik dari pelanggan",
  cek_layak: "Cek fisik: layak pakai (alur lama)",
  rusak: "Ditandai rusak",
  pindah_pelanggan: "Pelanggan dipindah ke sales lain",
  kembali_mora: "Dikembalikan ke kantor Mora",
}

export function isDeviceStatus(v: string | undefined): v is DeviceStatus {
  return !!v && v in DEVICE_STATUS_LABEL
}
