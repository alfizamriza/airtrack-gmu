import { CalendarCheck, Handshake, Percent, Sigma, Target, UserRound } from "lucide-react"
import { cn } from "cn"
import { formatNumber } from "@/lib/format"
import {
  formatDec,
  formatGap,
  formatPct,
  isBehind,
  metrics,
  progress,
  sumCounts,
  type PerfCounts,
  type PerfReport,
} from "@/lib/performance"
import { Badge } from "@/components/ui/badge"
import { MiniStat, PctCell } from "./report-cells"
import { SalesTable } from "./sales-table"

function StatCard({
  label,
  icon: Icon,
  value,
  caption,
  children,
}: {
  label: string
  icon: React.ComponentType<{ className?: string }>
  value: string
  caption?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 rounded-3xl border border-border bg-card p-5 md:p-6 print:rounded-xl print:p-3">
      <span className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums md:text-[44px] print:text-2xl">
          {value}
        </span>
        {children}
      </span>
      {caption ? <span className="text-[13px] text-muted-foreground">{caption}</span> : null}
    </div>
  )
}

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

// Laporan "Dashboard Monitoring Tim MORA": dipakai halaman admin dan link publik /r/<token>
export function PerformanceReport({ report, admin }: { report: PerfReport; admin: boolean }) {
  const wd = report.working_days
  const el = report.elapsed_days
  const monthProgress = progress(report)
  const total = sumCounts(report.areas)
  const tm = metrics(total, wd)

  return (
    <div className="flex flex-col gap-4 md:gap-6 print:gap-3">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 print:grid-cols-6 print:gap-2">
        <StatCard
          label="Target (hari)"
          icon={Target}
          value={formatNumber(total.target_days)}
          caption={`${formatNumber(wd)} hari dihitung × sales bertarget`}
        />
        <StatCard
          label="Hari tercapai"
          icon={CalendarCheck}
          value={formatNumber(total.achieved_days)}
          caption={`Gap ${formatGap(tm.gap)} hari`}
        />
        <StatCard
          label="Capaian"
          icon={Percent}
          value={formatPct(tm.pct)}
          caption={`${formatNumber(el)} dari ${formatNumber(wd)} hari kerja sudah lewat (${formatPct(monthProgress)})`}
        >
          {isBehind(tm.pct, monthProgress) ? <Badge variant="warning">Di bawah progres bulan</Badge> : null}
        </StatCard>
        <StatCard
          label="Total pencapaian"
          icon={Sigma}
          value={formatNumber(tm.total)}
          caption={`ACT + AGEN · rata-rata ${formatDec(tm.avg)}/hari`}
        />
        <StatCard
          label="Total ACT"
          icon={UserRound}
          value={formatNumber(total.act)}
          caption={
            total.not_input > 0
              ? `${formatNumber(total.not_input)} belum diinput sales`
              : "Pelanggan aktif menurut tanggal aktivasi"
          }
        />
        <StatCard
          label="Total AGEN"
          icon={Handshake}
          value={formatNumber(total.agen)}
          caption="Agen baru terverifikasi"
        />
      </div>

      <section aria-labelledby="perf-area" className="flex flex-col gap-3 print:break-inside-avoid">
        <h2 id="perf-area" className="text-lg font-semibold tracking-tight text-ink">
          01 Performa setiap area
        </h2>
        <div className="hidden overflow-x-auto rounded-3xl border border-border bg-card md:block print:block print:rounded-xl">
          <table className="w-full text-sm print:text-[11px]">
            <thead className="border-b border-border">
              <tr>
                <th className={th}>Area</th>
                <th className={cn(th, "text-right")}>Target (hari)</th>
                <th className={cn(th, "text-right")}>Hari tercapai</th>
                <th className={cn(th, "text-right")}>Capaian</th>
                <th className={cn(th, "text-right")}>Gap (hari)</th>
                <th className={cn(th, "text-right")}>Total ACT</th>
                <th className={cn(th, "text-right")}>Total AGEN</th>
                <th className={cn(th, "text-right")}>Total pencapaian</th>
                <th className={cn(th, "text-right")}>Rata-rata/hari</th>
                <th className={cn(th, "text-right")}>Stock tim</th>
              </tr>
            </thead>
            <tbody>
              {report.areas.map((a) => (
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
        </div>

        <ul className="flex flex-col gap-3 md:hidden print:hidden">
          {[
            ...report.areas.map((a) => ({ key: String(a.area_id ?? "none"), name: a.name, c: a as PerfCounts })),
            { key: "total", name: "TOTAL GMU", c: total },
          ].map(({ key, name, c }) => {
            const m = metrics(c, wd)
            return (
              <li
                key={key}
                className={cn(
                  "flex flex-col gap-3 rounded-3xl border border-border p-5",
                  key === "total" ? "bg-tint" : "bg-card"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{name}</span>
                  <PctCell pct={m.pct} monthProgress={monthProgress} />
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <MiniStat
                    label="Hari tercapai"
                    value={`${formatNumber(c.achieved_days)}/${formatNumber(c.target_days)}`}
                  />
                  <MiniStat label="ACT · AGEN" value={`${formatNumber(c.act)} · ${formatNumber(c.agen)}`} />
                  <MiniStat label="Stock" value={c.stock > 0 ? formatNumber(c.stock) : "-"} />
                  <MiniStat label="Gap (hari)" value={formatGap(m.gap)} />
                  <MiniStat label="Total" value={formatNumber(m.total)} />
                  <MiniStat label="Rata²/hari" value={formatDec(m.avg)} />
                </dl>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="perf-sales" className="flex flex-col gap-3">
        <h2 id="perf-sales" className="text-lg font-semibold tracking-tight text-ink">
          02 Performa sales
        </h2>
        <SalesTable sales={report.sales} workingDays={wd} monthProgress={monthProgress} admin={admin} />
      </section>

      <p className="text-[13px] text-muted-foreground">
        Target (hari) = {formatNumber(wd)} hari dihitung untuk setiap sales yang punya target per hari (default 1). Hari
        tercapai = hari Senin–Jumat dengan ACT + AGEN mencapai target per hari. Capaian = hari tercapai ÷ target (hari);
        badge kuning = di bawah progres bulan ({formatPct(monthProgress)}). ACT = pelanggan dengan tanggal aktivasi
        MyRepublic di hari itu, dihitung untuk sales yang menginput penjualan di aplikasi. AGEN = agen baru yang
        diverifikasi admin di hari itu. Rata-rata/hari = total pencapaian ÷ {formatNumber(wd)} hari dihitung. Stock tim
        = modem yang sedang dibawa sales.
        {total.not_input > 0
          ? ` ${formatNumber(total.not_input)} pelanggan belum diinput sales; dihitung untuk pemilik kode sales di laporan MyRepublic.`
          : null}
      </p>
    </div>
  )
}
