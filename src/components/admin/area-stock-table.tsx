import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"
import { formatDate, formatNumber } from "@/lib/format"
import { daysSince } from "@/lib/report-range"
import type { AreaStockRow, AreaStockTotal } from "@/lib/area-stock"
import { Badge } from "@/components/ui/badge"

// Kolom: Area | Di gudang | Dibawa sales | Total belum terjual | Lewat batas
const GRID = "grid grid-cols-[minmax(0,1.8fr)_repeat(4,minmax(0,1fr))] items-center gap-3"

function Num({ n, tone }: { n: number; tone?: "danger" }) {
  return (
    <span
      className={cn(
        "text-right tabular-nums",
        tone === "danger" && n > 0 ? "font-medium text-danger-foreground" : "text-ink"
      )}
    >
      {formatNumber(n)}
    </span>
  )
}

function AreaDetail({ row, staleDays }: { row: AreaStockRow; staleDays: number }) {
  return (
    <div className="flex flex-col gap-4 border-t border-border bg-background/60 px-5 py-4">
      {row.isWarehouse ? (
        <p className="text-sm text-muted-foreground">
          Gudang: <span className="font-medium text-ink tabular-nums">{formatNumber(row.gudang)}</span> modem.{" "}
          <Link
            href="/admin/modem?status=gudang"
            className="font-medium text-primary-strong outline-none hover:underline focus-visible:underline"
          >
            Lihat daftar SN gudang
          </Link>
        </p>
      ) : null}
      {row.sales.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada modem yang dibawa sales di area ini.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {row.sales.map((s) => (
            <li key={s.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-medium text-ink">
                  {s.name}
                  {s.code ? (
                    <span className="ml-1.5 text-[13px] text-muted-foreground tabular-nums">{s.code}</span>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  <span className="font-medium text-ink tabular-nums">{formatNumber(s.held)}</span> dipegang
                  {s.oldest ? (
                    <>
                      {" "}
                      · tertua sejak <span className="tabular-nums">{formatDate(s.oldest)}</span> (
                      <span
                        className={cn(
                          "tabular-nums",
                          daysSince(s.oldest) > staleDays && "font-medium text-danger-foreground"
                        )}
                      >
                        {daysSince(s.oldest)} hari
                      </span>
                      )
                    </>
                  ) : null}
                </span>
              </div>
              <ul aria-label={`SN dipegang ${s.name}`} className="flex flex-wrap gap-1.5">
                {s.devices.map((d) => (
                  <li key={d.sn}>
                    <Link
                      href={`/admin/modem/${encodeURIComponent(d.sn)}`}
                      title={d.since ? `Dibawa sejak ${formatDate(d.since)}` : undefined}
                      className={cn(
                        "inline-flex h-8 items-center rounded-full border px-3 font-mono text-[13px] tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30",
                        d.stale
                          ? "border-transparent bg-danger text-danger-foreground"
                          : "border-border bg-card text-ink"
                      )}
                    >
                      {d.sn}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Stok belum terjual per area (keadaan saat ini). Klik baris untuk rincian per sales dan SN.
export function AreaStockTable({
  rows,
  total,
  staleDays,
}: {
  rows: AreaStockRow[]
  total: AreaStockTotal
  staleDays: number
}) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-border bg-card">
      <div className="min-w-[640px]">
        <div className={cn(GRID, "border-b border-border px-5 py-3 text-[13px] font-medium text-muted-foreground")}>
          <span>Area</span>
          <span className="text-right">Di gudang</span>
          <span className="text-right">Dibawa sales</span>
          <span className="text-right">Total belum terjual</span>
          <span className="text-right">Lewat {staleDays} hari</span>
        </div>
        {rows.map((r) => (
          <details key={r.key} className="group border-b border-border">
            <summary
              className={cn(
                GRID,
                "cursor-pointer list-none px-5 py-3 outline-none hover:bg-tint/40 focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-inset [&::-webkit-details-marker]:hidden"
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
                <span className={cn("truncate font-medium", r.isArea ? "text-ink" : "text-muted-foreground")}>
                  {r.name}
                </span>
                {r.isArea && r.total === 0 ? <Badge variant="warning">Stok habis</Badge> : null}
              </span>
              <Num n={r.gudang} />
              <Num n={r.dibawa} />
              <span className="text-right font-semibold text-ink tabular-nums">{formatNumber(r.total)}</span>
              <Num n={r.stale} tone="danger" />
            </summary>
            <AreaDetail row={r} staleDays={staleDays} />
          </details>
        ))}
        <div className={cn(GRID, "bg-tint px-5 py-3 font-semibold text-ink")}>
          <span className="pl-6">Total GMU</span>
          <span className="text-right tabular-nums">{formatNumber(total.gudang)}</span>
          <span className="text-right tabular-nums">{formatNumber(total.dibawa)}</span>
          <span className="text-right tabular-nums">{formatNumber(total.total)}</span>
          <span className="text-right tabular-nums">{formatNumber(total.stale)}</span>
        </div>
      </div>
    </div>
  )
}
