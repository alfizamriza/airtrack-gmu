import { MONTH_NAME_ID } from "@/lib/report-import"

// Hasil fungsi performance_report / performance_report_shared (jsonb)
export type PerfCounts = { target: number; act: number; agen: number; not_input: number }

export type PerfArea = PerfCounts & { area_id: number | null; name: string; stock: number }

export type PerfSales = PerfCounts & {
  name: string
  area_id: number | null
  area_name: string
  has_account: boolean
  // Hanya di laporan admin (tidak ada di link publik)
  sales_id?: string | null
  code?: string | null
}

export type PerfReport = {
  period: string // YYYY-MM-01
  working_days: number
  working_days_default: number
  working_days_set: boolean
  elapsed_days: number
  areas: PerfArea[]
  sales: PerfSales[]
  expires_at?: string
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)
const str = (v: unknown) => (typeof v === "string" ? v : "")
const idOrNull = (v: unknown) => (typeof v === "number" ? v : null)

function counts(o: Record<string, unknown>): PerfCounts {
  return { target: num(o.target), act: num(o.act), agen: num(o.agen), not_input: num(o.not_input) }
}

// Validasi ringan bentuk jsonb dari database
export function parsePerfReport(raw: unknown): PerfReport | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!/^\d{4}-\d{2}-01$/.test(str(r.period))) return null
  const list = (v: unknown) => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [])
  return {
    period: str(r.period),
    working_days: Math.max(1, num(r.working_days)),
    working_days_default: num(r.working_days_default),
    working_days_set: r.working_days_set === true,
    elapsed_days: num(r.elapsed_days),
    areas: list(r.areas).map((a) => ({ ...counts(a), area_id: idOrNull(a.area_id), name: str(a.name), stock: num(a.stock) })),
    sales: list(r.sales).map((s) => ({
      ...counts(s),
      name: str(s.name),
      area_id: idOrNull(s.area_id),
      area_name: str(s.area_name),
      has_account: s.has_account === true,
      sales_id: typeof s.sales_id === "string" ? s.sales_id : null,
      code: typeof s.code === "string" ? s.code : null,
    })),
    expires_at: typeof r.expires_at === "string" ? r.expires_at : undefined,
  }
}

export type PerfMetrics = {
  total: number
  pct: number | null // total / target; null kalau target 0
  gap: number // total - target
  avgElapsed: number // per hari kerja yang sudah lewat
  avgMonth: number // per hari kerja sebulan
}

export function metrics(c: PerfCounts, workingDays: number, elapsedDays: number): PerfMetrics {
  const total = c.act + c.agen
  return {
    total,
    pct: c.target > 0 ? total / c.target : null,
    gap: total - c.target,
    avgElapsed: elapsedDays > 0 ? total / elapsedDays : 0,
    avgMonth: workingDays > 0 ? total / workingDays : 0,
  }
}

export function sumCounts(rows: PerfCounts[]): PerfCounts {
  return rows.reduce(
    (a, r) => ({ target: a.target + r.target, act: a.act + r.act, agen: a.agen + r.agen, not_input: a.not_input + r.not_input }),
    { target: 0, act: 0, agen: 0, not_input: 0 }
  )
}

export function progress(r: Pick<PerfReport, "working_days" | "elapsed_days">): number {
  return r.working_days > 0 ? Math.min(1, r.elapsed_days / r.working_days) : 0
}

// Capaian di bawah progres bulan = tertinggal
export function isBehind(pct: number | null, monthProgress: number): boolean {
  return pct !== null && pct < monthProgress
}

const pctFmt = new Intl.NumberFormat("id-ID", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 })
const decFmt = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const intFmt = new Intl.NumberFormat("id-ID", { signDisplay: "exceptZero" })

export const formatPct = (v: number | null) => (v === null ? "-" : pctFmt.format(v))
export const formatDec = (v: number) => decFmt.format(v)
export const formatGap = (v: number) => intFmt.format(v)

// "2026-12" <-> "2026-12-01"
export function periodFromParam(v: string): string | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(v)
  return m ? `${m[1]}-${m[2]}-01` : null
}

export function periodLabel(period: string): string {
  const [y, m] = period.split("-")
  return `${MONTH_NAME_ID[Number(m) - 1] ?? m} ${y}`
}
