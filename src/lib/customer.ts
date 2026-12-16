import type { Database } from "@/types/database"

type Enums = Database["public"]["Enums"]
export type FollowupType = Enums["followup_type"]
export type FollowupResult = Enums["followup_result"]
export type FollowupChannel = Enums["followup_channel"]
export type FollowupStatus = Enums["followup_status"]
export type TicketCategory = Enums["ticket_category"]
export type TicketStatus = Enums["ticket_status"]
export type PickupStatus = Enums["pickup_status"]

type BadgeVariant = "success" | "warning" | "danger" | "neutral" | "tint"

// v_customer_status.map_status (warna peta dan daftar pelanggan), dari laporan MyRepublic terbaru:
// dismantle = Proposed to Dismantle/Disconnected/Terminated, tidak_bayar = tidak ada di laporan bulan terbaru
export type MapStatus = "aktif" | "suspended" | "tidak_bayar" | "dismantle" | "menunggu"
export const MAP_STATUSES: MapStatus[] = ["aktif", "suspended", "tidak_bayar", "dismantle", "menunggu"]
export const MAP_STATUS_LABEL: Record<MapStatus, string> = {
  aktif: "Aktif",
  suspended: "Suspended",
  tidak_bayar: "Tidak bayar",
  dismantle: "Dismantle",
  menunggu: "Menunggu cocok",
}
export const MAP_STATUS_VARIANT: Record<MapStatus, BadgeVariant> = {
  aktif: "success",
  suspended: "warning",
  tidak_bayar: "warning",
  dismantle: "danger",
  menunggu: "neutral",
}
export function isMapStatus(v: unknown): v is MapStatus {
  return typeof v === "string" && (MAP_STATUSES as string[]).includes(v)
}

export const FOLLOWUP_TYPE_LABEL: Record<FollowupType, string> = {
  cek_instalasi: "Cek instalasi",
  sapa: "Sapa pelanggan",
  reminder_bayar: "Pengingat bayar",
  konfirmasi_perbaikan: "Konfirmasi WiFi",
  tawar_perpanjangan: "Tawar perpanjangan",
}

export const FOLLOWUP_RESULT_LABEL: Record<FollowupResult, string> = {
  respon: "Merespon",
  tidak_respon: "Tidak merespon",
  sudah_bisa: "WiFi sudah bisa",
  belum_bisa: "WiFi belum bisa",
}

export const FOLLOWUP_CHANNEL_LABEL: Record<FollowupChannel, string> = {
  wa: "WhatsApp",
  telepon: "Telepon",
  kunjungan: "Kunjungan",
}

export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  wifi_tidak_konek: "WiFi tidak konek",
  sinyal_lemah: "Sinyal lemah",
  lambat: "Lambat",
  modem_rusak: "Modem rusak/mati",
  lainnya: "Lainnya",
}

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  baru: "Baru",
  ditangani: "Ditangani",
  menunggu_konfirmasi: "Menunggu konfirmasi",
  selesai: "Selesai",
}
export const TICKET_STATUS_VARIANT: Record<TicketStatus, BadgeVariant> = {
  baru: "danger",
  ditangani: "warning",
  menunggu_konfirmasi: "tint",
  selesai: "success",
}

export const PICKUP_STATUS_LABEL: Record<PickupStatus, string> = {
  perlu_ditarik: "Perlu ditarik",
  dijadwalkan: "Dijadwalkan",
  ditarik: "Ditarik",
  batal: "Batal",
  gagal: "Gagal",
}
export const PICKUP_STATUS_VARIANT: Record<PickupStatus, BadgeVariant> = {
  perlu_ditarik: "danger",
  dijadwalkan: "warning",
  ditarik: "success",
  batal: "neutral",
  gagal: "neutral",
}

export const TICKET_CATEGORIES: TicketCategory[] = [
  "wifi_tidak_konek",
  "sinyal_lemah",
  "lambat",
  "modem_rusak",
  "lainnya",
]
export const TICKET_STATUSES: TicketStatus[] = ["baru", "ditangani", "menunggu_konfirmasi", "selesai"]
export function isTicketStatus(v: unknown): v is TicketStatus {
  return typeof v === "string" && (TICKET_STATUSES as string[]).includes(v)
}
export function isTicketCategory(v: unknown): v is TicketCategory {
  return typeof v === "string" && (TICKET_CATEGORIES as string[]).includes(v)
}

const DAY_MS = 86_400_000
// Lama tiket dalam hari penuh (sampai selesai, atau sampai sekarang).
// Membaca jam: panggil hanya setelah createClient() (CLAUDE.md pola 4).
export function ticketAgeDays(createdAt: string, resolvedAt: string | null): number {
  const end = resolvedAt ? Date.parse(resolvedAt) : Date.now()
  return Math.max(0, Math.floor((end - Date.parse(createdAt)) / DAY_MS))
}

// Batas created_at untuk tiket yang terbuka lebih dari `days` hari. Membaca jam: setelah createClient().
export function ticketOverdueCutoff(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString()
}

// Indikator lampu CPE (tickets.cpe_lights, pilihan ganda)
export const CPE_LIGHTS = ["merah", "hijau", "biru", "kuning", "mati", "berkedip"] as const
export type CpeLight = (typeof CPE_LIGHTS)[number]
export const CPE_LIGHT_LABEL: Record<CpeLight, string> = {
  merah: "Merah",
  hijau: "Hijau",
  biru: "Biru",
  kuning: "Kuning",
  mati: "Mati",
  berkedip: "Berkedip",
}
export function isCpeLight(v: unknown): v is CpeLight {
  return typeof v === "string" && (CPE_LIGHTS as readonly string[]).includes(v)
}
