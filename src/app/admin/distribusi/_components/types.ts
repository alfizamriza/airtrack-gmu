// Di file biasa (bukan "use client") supaya halaman server bisa membaca nilainya
export const DISTRIBUSI_TABS = ["serah", "retur", "transfer", "mora"] as const
export type DistribusiTab = (typeof DISTRIBUSI_TABS)[number]

// Permintaan transfer / retur yang masih menunggu, sudah diratakan untuk client
export type PendingRequest = {
  id: number
  sn: string
  from: string
  to: string | null
  note: string | null
  createdAt: string // sudah diformat DD/MM/YYYY HH:mm WIB
}
