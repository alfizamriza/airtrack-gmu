"use client"

// Dimuat lewat next/dynamic (ssr: false) dari customer-map.tsx: Leaflet butuh window.
import "leaflet/dist/leaflet.css"
import * as React from "react"
import Link from "next/link"
import L from "leaflet"
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet"
import { MAP_STATUS_LABEL, type MapStatus } from "@/lib/customer"
import type { MapPoint } from "./customer-map"

// Pusat bawaan kalau belum ada titik: Banda Aceh
const DEFAULT_CENTER: [number, number] = [5.5483, 95.3238]

// Warna titik dari token status (DESIGN.md 2). Kelas ditulis utuh supaya terbaca Tailwind.
const DOT_CLASS: Record<MapStatus, string> = {
  aktif: "bg-success-foreground",
  suspended: "bg-danger-foreground",
  menunggu: "bg-warning-foreground",
}

const iconCache = new Map<string, L.DivIcon>()
function dotIcon(status: MapStatus, ticket: boolean): L.DivIcon {
  const key = `${status}-${ticket}`
  let icon = iconCache.get(key)
  if (!icon) {
    // Tiket terbuka: titik lebih besar dengan tanda seru
    const html = ticket
      ? `<span class="flex size-6 items-center justify-center rounded-full border-2 border-card ${DOT_CLASS[status]} text-[13px] font-bold leading-none text-card shadow-md">!</span>`
      : `<span class="block size-4 rounded-full border-2 border-card ${DOT_CLASS[status]} shadow-md"></span>`
    const size = ticket ? 24 : 16
    icon = L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
    iconCache.set(key, icon)
  }
  return icon
}

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap()
  const key = points.map((p) => p.id).join(",")
  React.useEffect(() => {
    if (points.length === 0) return
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 16)
      return
    }
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [32, 32], maxZoom: 16 })
    // Hanya saat kumpulan titik berubah (filter baru), bukan setiap render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

export default function CustomerMapLeaflet({
  points,
  hrefBase,
  showSales,
  className,
}: {
  points: MapPoint[]
  hrefBase: string
  showSales: boolean
  className: string
}) {
  return (
    <div className={`isolate overflow-hidden rounded-3xl border border-border ${className}`}>
      <MapContainer center={DEFAULT_CENTER} zoom={12} className="h-full w-full">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        {points.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={dotIcon(p.status, p.openTickets > 0)}>
            <Popup>
              <div className="flex min-w-48 flex-col gap-1 font-sans text-sm text-ink">
                <span className="text-[15px] font-semibold">{p.name}</span>
                <span>{MAP_STATUS_LABEL[p.status]}</span>
                <span className="font-mono text-[13px]">SN {p.sn}</span>
                {p.area || (showSales && p.sales) ? (
                  <span className="text-[13px] text-muted-foreground">
                    {[p.area, showSales ? p.sales : null].filter(Boolean).join(" · ")}
                  </span>
                ) : null}
                {p.openTickets > 0 ? (
                  <span className="text-[13px] font-medium text-danger-foreground">
                    {p.openTickets} keluhan terbuka
                  </span>
                ) : null}
                <Link href={`${hrefBase}/${p.id}`} className="mt-1 font-medium text-primary-strong underline">
                  Lihat detail
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
        <FitBounds points={points} />
      </MapContainer>
    </div>
  )
}
