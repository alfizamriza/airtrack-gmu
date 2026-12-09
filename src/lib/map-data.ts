import type { MapStatus } from "@/lib/customer"

// Data peta pelanggan (dipakai Server Component dan komponen peta di client)
export type MapPoint = {
  id: number // field_sale_id
  name: string
  lat: number
  lng: number
  status: MapStatus
  sn: string
  area: string | null
  sales: string | null
  openTickets: number
}

// Pelanggan tanpa GPS: satu lingkaran jumlah per area di titik pusat area.
// Tidak pernah dibuat titik palsu per pelanggan.
export type NoGpsCustomer = { id: number; name: string; sn: string; status: MapStatus }
export type NoGpsGroup = {
  key: string
  areaName: string
  // null = area tanpa titik pusat (atau "Tanpa area"): hanya tampil di daftar bawah peta
  center: [number, number] | null
  customers: NoGpsCustomer[]
}

// Bagi baris v_customer_status menjadi titik GPS dan grup tanpa GPS per area
export function splitByGps<R extends { lat: number | null; lng: number | null; area_id: number | null }>(
  rows: R[],
  areas: { id: number; name: string; center_lat: number | null; center_lng: number | null }[],
  toPoint: (r: R, lat: number, lng: number) => MapPoint,
  toCustomer: (r: R) => NoGpsCustomer
): { points: MapPoint[]; noGps: NoGpsGroup[] } {
  const points: MapPoint[] = []
  const groups = new Map<string, NoGpsGroup>()
  const areaById = new Map(areas.map((a) => [a.id, a]))
  for (const r of rows) {
    if (r.lat != null && r.lng != null) {
      points.push(toPoint(r, r.lat, r.lng))
      continue
    }
    const area = r.area_id != null ? areaById.get(r.area_id) : undefined
    const key = area ? String(area.id) : "none"
    let g = groups.get(key)
    if (!g) {
      g = {
        key,
        areaName: area?.name ?? "Tanpa area",
        center: area && area.center_lat != null && area.center_lng != null ? [area.center_lat, area.center_lng] : null,
        customers: [],
      }
      groups.set(key, g)
    }
    g.customers.push(toCustomer(r))
  }
  const order = new Map(areas.map((a, i) => [String(a.id), i]))
  const noGps = [...groups.values()].sort((a, b) => (order.get(a.key) ?? 1e9) - (order.get(b.key) ?? 1e9))
  return { points, noGps }
}
