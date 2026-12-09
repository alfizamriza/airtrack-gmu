import { CalendarClock, CheckCircle2, Handshake, Percent, Target, UserRound } from "lucide-react"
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

// Laporan "Dashboard Monitoring Tim MORA": dipakai halaman admin dan link publik /r/<token>
export function PerformanceReport({ report, admin }: { report: PerfReport; admin: boolean }) {
  const wd = report.working_days
  const el = report.elapsed_days
  const monthProgress = progress(report)
  const total = sumCounts(report.areas)
  const tm = metrics(total, wd, el)

  return (
    <div className="flex flex-col gap-4 md:gap-6 print:gap-3">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 print:grid-cols-6 print:gap-2">
        <StatCard label="Target" icon={Target} value={formatNumber(total.target)} caption="Jumlah target semua sales" />
        <StatCard
          label="Tercapai"
          icon={CheckCircle2}
          value={formatNumber(tm.total)}
          caption={total.not_input > 0 ? `${formatNumber(total.not_input)} belum diinput sales` : "Semua sudah diinput sales"}
        />
        <StatCard label="Capaian" icon={Percent} value={formatPct(tm.pct)} caption={`Gap ${formatGap(tm.gap)}`}>
          {isBehind(tm.pct, monthProgress) ? <Badge variant="warning">Di bawah progres bulan</Badge> : null}
        </StatCard>
        <StatCard label="ACT" icon={UserRound} value={formatNumber(total.act)} caption="Dijual langsung oleh sales" />
        <StatCard label="AGEN" icon={Handshake} value={formatNumber(total.agen)} caption="Lewat agen/mitra" />
        <StatCard
          label="Progres bulan"
          icon={CalendarClock}
          value={formatPct(monthProgress)}
          caption={`${formatNumber(el)} dari ${formatNumber(wd)} hari kerja`}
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
                <th className={cn(th, "text-right")}>Target</th>
                <th className={cn(th, "text-right")}>Tercapai</th>
                <th className={cn(th, "text-right")}>Capaian</th>
                <th className={cn(th, "text-right")}>Gap</th>
                <th className={cn(th, "text-right")}>ACT</th>
                <th className={cn(th, "text-right")}>AGEN</th>
                <th className={cn(th, "text-right")}>Rata-rata/hari berjalan</th>
                <th className={cn(th, "text-right")}>Rata-rata/hari kerja</th>
                <th className={cn(th, "text-right")}>Stock tim</th>
              </tr>
            </thead>
            <tbody>
              {report.areas.map((a) => {
                const m = metrics(a, wd, el)
                return (
                  <tr key={a.area_id ?? "none"} className="border-b border-border last:border-0">
                    <td className={cn(td, "font-medium text-ink")}>{a.name}</td>
                    <td className={cn(td, "text-right")}>{formatNumber(a.target)}</td>
                    <td className={cn(td, "text-right")}>{formatNumber(m.total)}</td>
                    <td className={cn(td, "text-right")}>
                      <PctCell pct={m.pct} monthProgress={monthProgress} />
                    </td>
                    <td className={cn(td, "text-right")}>{formatGap(m.gap)}</td>
                    <td className={cn(td, "text-right")}>{formatNumber(a.act)}</td>
                    <td className={cn(td, "text-right")}>{formatNumber(a.agen)}</td>
                    <td className={cn(td, "text-right")}>{formatDec(m.avgElapsed)}</td>
                    <td className={cn(td, "text-right")}>{formatDec(m.avgMonth)}</td>
                    <td className={cn(td, "text-right")}>{a.stock > 0 ? formatNumber(a.stock) : "-"}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="border-t-2 border-border bg-tint font-semibold text-ink">
              <tr>
                <td className={td}>TOTAL GMU</td>
                <td className={cn(td, "text-right")}>{formatNumber(total.target)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(tm.total)}</td>
                <td className={cn(td, "text-right")}>
                  <PctCell pct={tm.pct} monthProgress={monthProgress} />
                </td>
                <td className={cn(td, "text-right")}>{formatGap(tm.gap)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(total.act)}</td>
                <td className={cn(td, "text-right")}>{formatNumber(total.agen)}</td>
                <td className={cn(td, "text-right")}>{formatDec(tm.avgElapsed)}</td>
                <td className={cn(td, "text-right")}>{formatDec(tm.avgMonth)}</td>
                <td className={cn(td, "text-right")}>
                  {formatNumber(report.areas.reduce((n, a) => n + a.stock, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <ul className="flex flex-col gap-3 md:hidden print:hidden">
          {[...report.areas.map((a) => ({ key: String(a.area_id ?? "none"), name: a.name, c: a, stock: a.stock })),
            { key: "total", name: "TOTAL GMU", c: total, stock: report.areas.reduce((n, a) => n + a.stock, 0) }].map(
            ({ key, name, c, stock }) => {
              const m = metrics(c, wd, el)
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
                    <MiniStat label="Tercapai" value={`${formatNumber(m.total)}/${formatNumber(c.target)}`} />
                    <MiniStat label="ACT · AGEN" value={`${formatNumber(c.act)} · ${formatNumber(c.agen)}`} />
                    <MiniStat label="Stock" value={stock > 0 ? formatNumber(stock) : "-"} />
                    <MiniStat label="Gap" value={formatGap(m.gap)} />
                    <MiniStat label="Rata²/hari jalan" value={formatDec(m.avgElapsed)} />
                    <MiniStat label="Rata²/hari kerja" value={formatDec(m.avgMonth)} />
                  </dl>
                </li>
              )
            }
          )}
        </ul>
      </section>

      <section aria-labelledby="perf-sales" className="flex flex-col gap-3">
        <h2 id="perf-sales" className="text-lg font-semibold tracking-tight text-ink">
          02 Performa sales
        </h2>
        <SalesTable sales={report.sales} workingDays={wd} elapsedDays={el} monthProgress={monthProgress} admin={admin} />
      </section>

      <p className="text-[13px] text-muted-foreground">
        Tercapai = langganan dengan tanggal aktivasi di bulan ini menurut laporan MyRepublic. Badge kuning = capaian di
        bawah progres bulan ({formatPct(monthProgress)}). Rata-rata/hari berjalan = tercapai ÷ hari kerja yang sudah
        lewat; rata-rata/hari kerja = tercapai ÷ {formatNumber(wd)} hari kerja. Stock tim = modem yang sedang dibawa
        sales di area itu.
        {total.not_input > 0
          ? ` ${formatNumber(total.not_input)} langganan belum diinput sales, dihitung sebagai ACT.`
          : null}
      </p>
    </div>
  )
}
