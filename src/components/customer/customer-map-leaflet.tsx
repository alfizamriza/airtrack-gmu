"use client"

// Dimuat lewat next/dynamic (ssr: false) dari customer-map.tsx: Leaflet butuh window.
import "leaflet/dist/leaflet.css"
import * as React from "react"
import Link from "next/link"
import L from "leaflet"
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet"
import { MAP_STATUS_LABEL, type MapStatus } from "@/lib/customer"
import type { MapPoint, NoGpsGroup } from "@/lib/map-data"
import { useLiveMount } from "@/hooks/use-live-mount"

// Pusat bawaan kalau belum ada titik: Banda Aceh
const DEFAULT_CENTER: [number, number] = [5.5483, 95.3238]

// Warna titik dari token status (DESIGN.md 2). Kelas ditulis utuh supaya terbaca Tailwind.
const DOT_CLASS: Record<MapStatus, string> = {
  aktif: "bg-success-foreground",
  suspended: "bg-warning-foreground",
  tidak_bayar: "bg-warning-foreground/55",
  dismantle: "bg-danger-foreground",
  menunggu: "bg-muted-foreground",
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

// Lingkaran garis putus-putus berisi jumlah, label di bawahnya. Ukuran naik pelan mengikuti jumlah.
function groupIcon(count: number): L.DivIcon {
  const size = Math.min(64, 36 + Math.round(Math.sqrt(count) * 4))
  const html = `<span class="flex flex-col items-center gap-1">
    <span class="flex items-center justify-center rounded-full border-2 border-dashed border-primary-strong bg-card/90 text-[15px] font-semibold text-primary-strong shadow-md" style="width:${size}px;height:${size}px">${count}</span>
    <span class="rounded-full bg-card/90 px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-ink shadow">${count} pelanggan belum ada GPS</span>
  </span>`
  return L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}

function FitBounds({ coords }: { coords: [number, number][] }) {
  const map = useMap()
  const key = coords.map((c) => c.join(":")).join(",")
  React.useEffect(() => {
    if (coords.length === 0) return
    if (coords.length === 1) {
      map.setView(coords[0], 16)
      return
    }
    map.fitBounds(L.latLngBounds(coords), { padding: [32, 32], maxZoom: 16 })
    // Hanya saat kumpulan titik berubah (filter baru), bukan setiap render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

export default function CustomerMapLeaflet({
  points,
  noGps,
  hrefBase,
  showSales,
  className,
}: {
  points: MapPoint[]
  noGps: NoGpsGroup[]
  hrefBase: string
  showSales: boolean
  className: string
}) {
  const live = useLiveMount()
  const placed = noGps.filter((g): g is NoGpsGroup & { center: [number, number] } => !!g.center)
  const coords: [number, number][] = [
    ...points.map((p): [number, number] => [p.lat, p.lng]),
    ...placed.map((g) => g.center),
  ]
  return (
    <div className={`isolate overflow-hidden rounded-3xl border border-border ${className}`}>
      {live ? (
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
          {placed.map((g) => (
            <Marker key={`nogps-${g.key}`} position={g.center} icon={groupIcon(g.customers.length)}>
              <Popup>
                <div className="flex max-h-72 min-w-56 flex-col gap-1 overflow-y-auto font-sans text-sm text-ink">
                  <span className="text-[15px] font-semibold">{g.areaName}</span>
                  <span className="text-[13px] text-muted-foreground">
                    {g.customers.length} pelanggan belum ada GPS. Titik ini pusat area, bukan lokasi rumah.
                  </span>
                  <ul className="mt-1 flex flex-col gap-1">
                    {g.customers.map((c) => (
                      <li key={c.id} className="flex flex-col">
                        <Link href={`${hrefBase}/${c.id}`} className="font-medium text-primary-strong underline">
                          {c.name}
                        </Link>
                        <span className="font-mono text-[12px] text-muted-foreground">
                          {c.sn} · {MAP_STATUS_LABEL[c.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Popup>
            </Marker>
          ))}
          <FitBounds coords={coords} />
        </MapContainer>
      ) : null}
    </div>
  )
}
