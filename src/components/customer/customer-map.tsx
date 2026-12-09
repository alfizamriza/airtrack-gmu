"use client"

import dynamic from "next/dynamic"
import { cn } from "cn"
import { Skeleton } from "@/components/ui/skeleton"
import { MAP_STATUSES, MAP_STATUS_LABEL, type MapStatus } from "@/lib/customer"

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

const LEGEND_DOT: Record<MapStatus, string> = {
  aktif: "bg-success-foreground",
  suspended: "bg-danger-foreground",
  menunggu: "bg-warning-foreground",
}

const Leaflet = dynamic(() => import("./customer-map-leaflet"), {
  ssr: false,
  loading: () => <Skeleton className="h-[70dvh] rounded-3xl" />,
})

// F-31: peta titik pelanggan. Leaflet dimuat hanya di browser.
export function CustomerMap({
  points,
  hrefBase,
  showSales = false,
  className = "h-[70dvh]",
}: {
  points: MapPoint[]
  hrefBase: string
  showSales?: boolean
  className?: string
}) {
  const counts = Object.fromEntries(MAP_STATUSES.map((s) => [s, points.filter((p) => p.status === s).length]))
  const withTicket = points.filter((p) => p.openTickets > 0).length
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Keterangan warna" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
        {MAP_STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("size-3 rounded-full", LEGEND_DOT[s])} />
            {MAP_STATUS_LABEL[s]} <span className="text-ink tabular-nums">{counts[s]}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="flex size-4 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-card">
            !
          </span>
          Keluhan terbuka <span className="text-ink tabular-nums">{withTicket}</span>
        </li>
      </ul>
      <Leaflet points={points} hrefBase={hrefBase} showSales={showSales} className={className} />
    </div>
  )
}
