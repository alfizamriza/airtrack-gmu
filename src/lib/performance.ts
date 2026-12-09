import { MONTH_NAME_ID } from "@/lib/report-import"

// Hasil fungsi performance_report / performance_report_shared (jsonb).
// Rumus berbasis hari (migrasi 20261215000000_tahap5_laporan_performa_harian.sql):
// target per hari per sales, hari tercapai = hari Senin–Jumat dengan ACT + AGEN >= target per hari.
export type PerfCounts = {
  per_day: number // target per hari (jumlah untuk area)
  target_days: number // target (hari) = hari dihitung untuk sales dengan target > 0
  achieved_days: number
  act: number
  agen: number
  not_input: number // ACT dari langganan yang belum diinput sales di aplikasi
  stock: number
}

export type PerfArea = PerfCounts & { area_id: number | null; name: string }

// sales = akun sales; kode = kode di laporan MyRepublic tanpa akun; tanpa = tidak ada sales
export type PerfSalesKind = "sales" | "kode" | "tanpa"

export type PerfSales = PerfCounts & {
  name: string
  area_id: number | null
  area_name: string
  has_account: boolean
  kind: PerfSalesKind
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
  return {
    per_day: num(o.per_day),
    target_days: num(o.target_days),
    achieved_days: num(o.achieved_days),
    act: num(o.act),
    agen: num(o.agen),
    not_input: num(o.not_input),
    stock: num(o.stock),
  }
}

function kindOf(o: Record<string, unknown>): PerfSalesKind {
  if (o.kind === "sales" || o.kind === "kode" || o.kind === "tanpa") return o.kind
  return o.has_account === true ? "sales" : "kode"
}

// Validasi ringan bentuk jsonb dari database
export function parsePerfReport(raw: unknown): PerfReport | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!/^\d{4}-\d{2}-01$/.test(str(r.period))) return null
  const list = (v: unknown) =>
    Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : []
  return {
    period: str(r.period),
    working_days: Math.max(1, num(r.working_days)),
    working_days_default: num(r.working_days_default),
    working_days_set: r.working_days_set === true,
    elapsed_days: num(r.elapsed_days),
    areas: list(r.areas).map((a) => ({ ...counts(a), area_id: idOrNull(a.area_id), name: str(a.name) })),
    sales: list(r.sales).map((s) => ({
      ...counts(s),
      name: str(s.name),
      area_id: idOrNull(s.area_id),
      area_name: str(s.area_name),
      has_account: s.has_account === true,
      kind: kindOf(s),
      sales_id: typeof s.sales_id === "string" ? s.sales_id : null,
      code: typeof s.code === "string" ? s.code : null,
    })),
    expires_at: typeof r.expires_at === "string" ? r.expires_at : undefined,
  }
}

export type PerfMetrics = {
  total: number // total pencapaian = ACT + AGEN
  pct: number | null // hari tercapai / target (hari); null kalau target 0
  gap: number // hari tercapai - target (hari); negatif = kurang
  avg: number // total pencapaian / hari dihitung
}

export function metrics(c: PerfCounts, workingDays: number): PerfMetrics {
  const total = c.act + c.agen
  return {
    total,
    pct: c.target_days > 0 ? c.achieved_days / c.target_days : null,
    gap: c.achieved_days - c.target_days,
    avg: workingDays > 0 ? total / workingDays : 0,
  }
}

export function sumCounts(rows: PerfCounts[]): PerfCounts {
  return rows.reduce<PerfCounts>(
    (a, r) => ({
      per_day: a.per_day + r.per_day,
      target_days: a.target_days + r.target_days,
      achieved_days: a.achieved_days + r.achieved_days,
      act: a.act + r.act,
      agen: a.agen + r.agen,
      not_input: a.not_input + r.not_input,
      stock: a.stock + r.stock,
    }),
    { per_day: 0, target_days: 0, achieved_days: 0, act: 0, agen: 0, not_input: 0, stock: 0 }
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
