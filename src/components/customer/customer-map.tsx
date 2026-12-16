"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { cn } from "cn"
import { Skeleton } from "@/components/ui/skeleton"
import { MAP_STATUSES, MAP_STATUS_LABEL, type MapStatus } from "@/lib/customer"

export type { MapPoint, NoGpsCustomer, NoGpsGroup } from "@/lib/map-data"
import type { MapPoint, NoGpsGroup } from "@/lib/map-data"

const LEGEND_DOT: Record<MapStatus, string> = {
  aktif: "bg-success-foreground",
  suspended: "bg-warning-foreground",
  tidak_bayar: "bg-warning-foreground/55",
  dismantle: "bg-danger-foreground",
  menunggu: "bg-muted-foreground",
}

const Leaflet = dynamic(() => import("./customer-map-leaflet"), {
  ssr: false,
  loading: () => <Skeleton className="h-[70dvh] rounded-3xl" />,
})

// F-31: peta titik pelanggan. Leaflet dimuat hanya di browser.
export function CustomerMap({
  points,
  noGps = [],
  hrefBase,
  showSales = false,
  className = "h-[70dvh]",
}: {
  points: MapPoint[]
  noGps?: NoGpsGroup[]
  hrefBase: string
  showSales?: boolean
  className?: string
}) {
  const noGpsTotal = noGps.reduce((n, g) => n + g.customers.length, 0)
  const noCenter = noGps.filter((g) => !g.center)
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
        {noGpsTotal > 0 ? (
          <li className="flex items-center gap-2">
            <span className="size-4 rounded-full border-2 border-dashed border-primary-strong bg-card" />
            Belum ada GPS <span className="text-ink tabular-nums">{noGpsTotal}</span>
          </li>
        ) : null}
      </ul>
      <Leaflet points={points} noGps={noGps} hrefBase={hrefBase} showSales={showSales} className={className} />
      {noCenter.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-3xl border border-dashed border-border bg-card p-4 text-sm">
          <span className="font-medium text-ink">Belum ada GPS dan tidak bisa ditaruh di peta</span>
          <span className="text-[13px] text-muted-foreground">
            Areanya belum punya titik pusat (atur di Master), atau pelanggan belum punya area.
          </span>
          <ul className="flex flex-col gap-1">
            {noCenter.map((g) => (
              <li key={g.key}>
                <details>
                  <summary className="cursor-pointer text-ink">
                    {g.areaName}: <span className="tabular-nums">{g.customers.length}</span> pelanggan
                  </summary>
                  <ul className="mt-1 flex flex-col gap-0.5 pl-4">
                    {g.customers.map((c) => (
                      <li key={c.id}>
                        <Link href={`${hrefBase}/${c.id}`} className="text-primary-strong hover:underline">
                          {c.name}
                        </Link>{" "}
                        <span className="font-mono text-[13px] text-muted-foreground">{c.sn}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
