export type HeldDevice = {
  id: number
  sn: string
  imei: string | null
  material: string | null
  since: string // DD/MM/YYYY
}

// Permintaan menunggu milik sales ini (sebagai pengaju)
export type OutgoingRequest = {
  id: number
  deviceId: number
  type: "transfer" | "retur"
  to: string | null
  createdAt: string
}

// Transfer masuk dari sales lain
export type IncomingTransfer = {
  id: number
  sn: string
  from: string
  note: string | null
  createdAt: string
}

export type SalesTarget = { value: string; label: string }
