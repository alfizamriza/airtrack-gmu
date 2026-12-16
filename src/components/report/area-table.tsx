"use client"

import { cn } from "cn"
import { formatNumber } from "@/lib/format"
import { formatDec, formatGap, metrics, type PerfArea, type PerfCounts } from "@/lib/performance"
import { SortButtonHead, useClientSort } from "@/components/table/client-sort"
import { PctCell } from "./report-cells"

const th = "h-10 px-3 text-left align-middle text-[13px] font-medium whitespace-nowrap text-muted-foreground"
const td = "h-12 px-3 align-middle whitespace-nowrap tabular-nums print:h-7"

function AreaCells({ c, wd, monthProgress }: { c: PerfCounts; wd: number; monthProgress: number }) {
  const m = metrics(c, wd)
  return (
    <>
      <td className={cn(td, "text-right")}>{formatNumber(c.target_days)}</td>
      <td className={cn(td, "text-right")}>{formatNumber(c.achieved_days)}</td>
      <td className={cn(td, "text-right")}>
        <PctCell pct={m.pct} monthProgress={monthProgress} />
      </td>
      <td className={cn(td, "text-right")}>{formatGap(m.gap)}</td>
      <td className={cn(td, "text-right")}>{formatNumber(c.act)}</td>
      <td className={cn(td, "text-right")}>{formatNumber(c.agen)}</td>
      <td className={cn(td, "text-right")}>{formatNumber(m.total)}</td>
      <td className={cn(td, "text-right")}>{formatDec(m.avg)}</td>
      <td className={cn(td, "text-right")}>{c.stock > 0 ? formatNumber(c.stock) : "-"}</td>
    </>
  )
}

const NUM_COLUMNS = [
  ["target", "Target (hari)"],
  ["achieved", "Hari tercapai"],
  ["pct", "Capaian"],
  ["gap", "Gap (hari)"],
  ["act", "Total ACT"],
  ["agen", "Total AGEN"],
  ["total", "Total pencapaian"],
  ["avg", "Rata-rata/hari"],
  ["stock", "Stock tim"],
] as const

// Tabel "Performa setiap area" (desktop dan cetak). Klik judul kolom untuk mengurutkan;
// baris TOTAL GMU tetap di bawah.
export function AreaTable({
  areas,
  total,
  wd,
  monthProgress,
}: {
  areas: PerfArea[]
  total: PerfCounts
  wd: number
  monthProgress: number
}) {
  const m = (a: PerfArea) => metrics(a, wd)
  const { sorted, sort, toggle } = useClientSort(areas, {
    area: (a: PerfArea) => a.name,
    target: (a: PerfArea) => a.target_days,
    achieved: (a: PerfArea) => a.achieved_days,
    pct: (a: PerfArea) => m(a).pct,
    gap: (a: PerfArea) => m(a).gap,
    act: (a: PerfArea) => a.act,
    agen: (a: PerfArea) => a.agen,
    total: (a: PerfArea) => m(a).total,
    avg: (a: PerfArea) => m(a).avg,
    stock: (a: PerfArea) => a.stock,
  })
  return (
    <table className="w-full text-sm print:text-[11px]">
      <thead className="border-b border-border">
        <tr>
          <SortButtonHead label="Area" sortKey="area" sort={sort} onSort={toggle} className={th} />
          {NUM_COLUMNS.map(([key, label]) => (
            <SortButtonHead
              key={key}
              label={label}
              sortKey={key}
              sort={sort}
              onSort={toggle}
              firstDir="desc"
              align="right"
              className={cn(th, "text-right")}
            />
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((a) => (
          <tr key={a.area_id ?? "none"} className="border-b border-border last:border-0">
            <td className={cn(td, "font-medium text-ink")}>{a.name}</td>
            <AreaCells c={a} wd={wd} monthProgress={monthProgress} />
          </tr>
        ))}
      </tbody>
      <tfoot className="border-t-2 border-border bg-tint font-semibold text-ink">
        <tr>
          <td className={td}>TOTAL GMU</td>
          <AreaCells c={total} wd={wd} monthProgress={monthProgress} />
        </tr>
      </tfoot>
    </table>
  )
}
