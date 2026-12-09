"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowDown, ArrowUp, ArrowUpDown, UserPlus } from "lucide-react"
import { cn } from "cn"
import { formatNumber } from "@/lib/format"
import { formatDec, formatGap, metrics, type PerfMetrics, type PerfSales } from "@/lib/performance"
import { Button } from "@/components/ui/button"
import { MiniStat, PctCell } from "./report-cells"

type SortKey =
  "default" | "name" | "area" | "target" | "achieved" | "pct" | "gap" | "act" | "agen" | "total" | "avg" | "stock"
type Row = PerfSales & { m: PerfMetrics; idx: number }

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Nama", numeric: false },
  { key: "area", label: "Area", numeric: false },
  { key: "target", label: "Target (hari)", numeric: true },
  { key: "achieved", label: "Hari tercapai", numeric: true },
  { key: "pct", label: "Capaian", numeric: true },
  { key: "gap", label: "Gap (hari)", numeric: true },
  { key: "act", label: "Total ACT", numeric: true },
  { key: "agen", label: "Total AGEN", numeric: true },
  { key: "total", label: "Total pencapaian", numeric: true },
  { key: "avg", label: "Rata-rata/hari", numeric: true },
  { key: "stock", label: "Stock tim", numeric: true },
]

function sortValue(r: Row, key: SortKey): number | string {
  switch (key) {
    case "name":
      return r.name.toLowerCase()
    case "area":
      return r.idx // urutan server = urutan area laporan
    case "target":
      return r.target_days
    case "achieved":
      return r.achieved_days
    case "total":
      return r.m.total
    case "avg":
      return r.m.avg
    case "stock":
      return r.stock
    case "pct":
      return r.m.pct ?? -1
    case "gap":
      return r.m.gap
    case "act":
      return r.act
    case "agen":
      return r.agen
    default:
      return r.idx
  }
}

function createHref(s: PerfSales) {
  const p = new URLSearchParams({ kode: s.code ?? "", nama: s.has_account ? "" : s.name })
  return `/admin/sales?${p.toString()}`
}

function NoAccountChip({ code, admin }: { code: string | null | undefined; admin: boolean }) {
  return (
    <span className="rounded-full bg-neutral px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-neutral-foreground">
      Kode tanpa akun{admin && code ? ` · ${code}` : ""}
    </span>
  )
}

const th = "h-10 px-3 text-left align-middle text-[13px] font-medium whitespace-nowrap text-muted-foreground"
const td = "h-12 px-3 align-middle whitespace-nowrap tabular-nums print:h-7"

// Target per hari yang bukan default 1 ditampilkan kecil di samping target (hari)
function PerDay({ r }: { r: PerfSales }) {
  if (r.kind !== "sales" || r.per_day === 1) return null
  return (
    <span className="ml-1 text-[12px] text-muted-foreground">
      {r.per_day === 0 ? "(tidak ditarget)" : `(${formatNumber(r.per_day)}/hari)`}
    </span>
  )
}

export function SalesTable({
  sales,
  workingDays,
  monthProgress,
  admin,
}: {
  sales: PerfSales[]
  workingDays: number
  monthProgress: number
  admin: boolean
}) {
  const [sort, setSort] = React.useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "default", dir: "asc" })

  const rows = React.useMemo(() => {
    const list: Row[] = sales.map((s, idx) => ({ ...s, m: metrics(s, workingDays), idx }))
    const dir = sort.dir === "asc" ? 1 : -1
    return list.sort((a, b) => {
      const va = sortValue(a, sort.key)
      const vb = sortValue(b, sort.key)
      if (va < vb) return -dir
      if (va > vb) return dir
      return a.idx - b.idx
    })
  }, [sales, workingDays, sort])

  function toggle(key: SortKey, numeric: boolean) {
    setSort(
      (s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: numeric ? "desc" : "asc" }) // angka: terbesar dulu
    )
  }

  if (sales.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card p-6 text-center text-muted-foreground">
        Belum ada sales aktif atau penjualan di periode ini.
      </p>
    )
  }

  const showAction = admin && sales.some((s) => s.kind === "kode" && s.code)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 md:hidden print:hidden">
        <label htmlFor="sales-sort" className="text-[13px] font-medium text-muted-foreground">
          Urutkan
        </label>
        <select
          id="sales-sort"
          value={`${sort.key}:${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(":") as [SortKey, "asc" | "desc"]
            setSort({ key, dir })
          }}
          className="h-11 flex-1 rounded-xl border border-input bg-card px-3 text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <option value="default:asc">Urutan area</option>
          <option value="achieved:desc">Hari tercapai terbanyak</option>
          <option value="total:desc">Total pencapaian terbanyak</option>
          <option value="pct:desc">Capaian tertinggi</option>
          <option value="pct:asc">Capaian terendah</option>
          <option value="name:asc">Nama A–Z</option>
        </select>
      </div>

      <div className="hidden overflow-x-auto rounded-3xl border border-border bg-card md:block print:block print:rounded-xl">
        <table className="w-full text-sm print:text-[11px]">
          <thead className="border-b border-border">
            <tr>
              <th className={cn(th, "text-right")}>No.</th>
              {COLUMNS.map((c) => {
                const active = sort.key === c.key
                const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown
                return (
                  <th
                    key={c.key}
                    className={cn(th, c.numeric && "text-right")}
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(c.key, c.numeric)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30",
                        active && "text-ink"
                      )}
                    >
                      {c.label}
                      <Icon className="size-3.5 print:hidden" aria-hidden="true" />
                    </button>
                  </th>
                )
              })}
              {showAction ? <th className={cn(th, "print:hidden")}>Aksi</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.sales_id ?? r.code ?? r.name}-${r.idx}`} className="border-b border-border last:border-0">
                <td className={cn(td, "text-right text-muted-foreground")}>{i + 1}</td>
                <td className={cn(td, "font-medium text-ink")}>
                  <span className="flex items-center gap-2">
                    {r.name}
                    {r.kind === "kode" ? <NoAccountChip code={r.code} admin={admin} /> : null}
                  </span>
                </td>
                <td className={td}>{r.area_name}</td>
                <td className={cn(td, "text-right")}>
                  {formatNumber(r.target_days)}
                  <PerDay r={r} />
                </td>
                <td className={cn(td, "text-right")}>{formatNumber(r.achieved_days)}</td>
                <td className={cn(td, "text-right")}>
                  <PctCell pct={r.m.pct} monthProgress={monthProgress} />
                </td>
                <td className={cn(td, "text-right")}>{formatGap(r.m.gap)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(r.act)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(r.agen)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(r.m.total)}</td>
                <td className={cn(td, "text-right")}>{formatDec(r.m.avg)}</td>
                <td className={cn(td, "text-right")}>{r.stock > 0 ? formatNumber(r.stock) : "-"}</td>
                {showAction ? (
                  <td className={cn(td, "print:hidden")}>
                    {r.kind === "kode" && r.code ? (
                      <Button variant="ghost" size="sm" render={<Link href={createHref(r)} />} nativeButton={false}>
                        <UserPlus /> Buat akun
                      </Button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden print:hidden">
        {rows.map((r) => (
          <li
            key={`${r.sales_id ?? r.code ?? r.name}-${r.idx}`}
            className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-semibold text-ink">{r.name}</span>
                <span className="text-[13px] text-muted-foreground">{r.area_name}</span>
                {r.kind === "kode" ? <NoAccountChip code={r.code} admin={admin} /> : null}
              </div>
              <PctCell pct={r.m.pct} monthProgress={monthProgress} />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <MiniStat
                label="Hari tercapai"
                value={`${formatNumber(r.achieved_days)}/${formatNumber(r.target_days)}`}
              />
              <MiniStat label="ACT · AGEN" value={`${formatNumber(r.act)} · ${formatNumber(r.agen)}`} />
              <MiniStat label="Gap (hari)" value={formatGap(r.m.gap)} />
              <MiniStat label="Total" value={formatNumber(r.m.total)} />
              <MiniStat label="Rata²/hari" value={formatDec(r.m.avg)} />
              <MiniStat label="Stock" value={r.stock > 0 ? formatNumber(r.stock) : "-"} />
            </dl>
            {admin && r.kind === "kode" && r.code ? (
              <Button variant="outline" render={<Link href={createHref(r)} />} nativeButton={false}>
                <UserPlus /> Buat akun
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  )
}
