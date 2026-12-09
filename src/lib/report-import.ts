// Parser laporan order MyRepublic (F-24, F-25). Murni (tanpa I/O): dipakai di browser
// untuk pratinjau, dan bentuk hasilnya divalidasi ulang di server.
//
// Tahan variasi file asli:
//  - nama kolom beda spasi / huruf besar / tanda baca ("FAB No." = "fab_no" = "Fab No")
//  - urutan kolom bebas (dicocokkan lewat nama)
//  - tanggal teks d/m/yy atau d/m/yyyy (tahun 2 digit = 20xx), atau yyyy-mm-dd
//  - sel bertipe tanggal Excel (serial): hari dan bulan SELALU ditukar, karena di file
//    asli Excel salah membaca d/m sebagai m/d (contoh 1 Oktober terbaca 10 Januari)
//  - sn_cpe alfanumerik, disimpan huruf besar
//  - baris tanpa FAB No. dilewati
//  - angka panjang (FAB, SN, IMSI, msisdn) yang terbaca sebagai number
//  - nominal "127.650", "Rp 127.650", atau number

type ColType = "text" | "code" | "sn" | "date" | "int" | "month"
type Target = { table: "sub" | "bill"; column: string } | null

type ColumnSpec = { key: string; label: string; type: ColType; target: Target; aliases?: string[] }

// 32 kolom laporan (dokumen kebutuhan 8.2). asm_name dan bsm_name dibaca tapi tidak disimpan.
export const REPORT_COLUMNS: ColumnSpec[] = [
  {
    key: "fab_no",
    label: "FAB No.",
    type: "code",
    target: { table: "sub", column: "fab_no" },
    aliases: ["fab", "fab_number"],
  },
  {
    key: "subscription_id",
    label: "subscription_id",
    type: "code",
    target: { table: "sub", column: "subscription_id" },
  },
  { key: "order_id", label: "order_id", type: "code", target: { table: "sub", column: "order_id" } },
  {
    key: "work_order_number",
    label: "work_order_number",
    type: "code",
    target: { table: "sub", column: "work_order_number" },
  },
  { key: "name", label: "name", type: "text", target: { table: "sub", column: "customer_name_masked" } },
  { key: "order_date", label: "order_date", type: "date", target: { table: "sub", column: "order_date" } },
  { key: "order_type", label: "order_type", type: "text", target: { table: "sub", column: "order_type" } },
  { key: "order_status", label: "order_status", type: "text", target: { table: "sub", column: "order_status" } },
  { key: "plan", label: "plan", type: "text", target: { table: "sub", column: "plan" } },
  {
    key: "sales_agent_code",
    label: "sales_agent_code",
    type: "code",
    target: { table: "sub", column: "sales_agent_code" },
  },
  {
    key: "sales_agent_name",
    label: "sales_agent_name",
    type: "text",
    target: { table: "sub", column: "sales_agent_name" },
  },
  { key: "asm", label: "asm", type: "code", target: { table: "sub", column: "asm_code" }, aliases: ["asm_code"] },
  { key: "asm_name", label: "asm_name", type: "text", target: null },
  { key: "bsm", label: "bsm", type: "code", target: { table: "sub", column: "bsm_code" }, aliases: ["bsm_code"] },
  { key: "bsm_name", label: "bsm_name", type: "text", target: null },
  { key: "site_name", label: "site_name", type: "text", target: { table: "sub", column: "site_name" } },
  { key: "city", label: "city", type: "text", target: { table: "sub", column: "city" } },
  {
    key: "delivery_status",
    label: "delivery_status",
    type: "text",
    target: { table: "sub", column: "delivery_status" },
  },
  { key: "delivery_type", label: "delivery_type", type: "text", target: { table: "sub", column: "delivery_type" } },
  {
    key: "service_activation_date",
    label: "service_activation_date",
    type: "date",
    target: { table: "sub", column: "service_activation_date" },
  },
  {
    key: "activation_date",
    label: "activation_date",
    type: "date",
    target: { table: "sub", column: "activation_date" },
  },
  { key: "sn_cpe", label: "sn_cpe", type: "sn", target: { table: "sub", column: "sn_cpe" }, aliases: ["sn"] },
  { key: "imsi", label: "imsi", type: "code", target: { table: "sub", column: "imsi" } },
  { key: "msisdn", label: "msisdn", type: "code", target: { table: "sub", column: "msisdn" } },
  { key: "month", label: "month", type: "month", target: { table: "bill", column: "month_label" } },
  { key: "service_status", label: "service_status", type: "text", target: { table: "bill", column: "service_status" } },
  { key: "invoice_amount", label: "invoice_amount", type: "int", target: { table: "bill", column: "invoice_amount" } },
  { key: "invoice_status", label: "invoice_status", type: "text", target: { table: "bill", column: "invoice_status" } },
  { key: "payment_amount", label: "payment_amount", type: "int", target: { table: "bill", column: "payment_amount" } },
  { key: "payment_method", label: "payment_method", type: "text", target: { table: "bill", column: "payment_method" } },
  { key: "cpe_status", label: "CPE Status", type: "text", target: { table: "bill", column: "cpe_status" } },
  {
    key: "revenue_before_tax",
    label: "revenue_before_tax",
    type: "int",
    target: { table: "bill", column: "revenue_before_tax" },
  },
]

export type SubscriptionRow = {
  fab_no: string
  subscription_id: string | null
  order_id: string | null
  work_order_number: string | null
  customer_name_masked: string | null
  order_date: string | null
  order_type: string | null
  order_status: string | null
  plan: string | null
  sales_agent_code: string | null
  sales_agent_name: string | null
  asm_code: string | null
  bsm_code: string | null
  site_name: string | null
  city: string | null
  delivery_status: string | null
  delivery_type: string | null
  service_activation_date: string | null
  activation_date: string | null
  sn_cpe: string | null
  imsi: string | null
  msisdn: string | null
}

export type BillingRow = {
  month_label: string | null
  service_status: string | null
  invoice_amount: number | null
  invoice_status: string | null
  payment_amount: number | null
  payment_method: string | null
  cpe_status: string | null
  revenue_before_tax: number | null
}

export type ReportRow = {
  rowNo: number // nomor baris di Excel (header = 1)
  sub: SubscriptionRow
  bill: BillingRow
  month: number | null // 1-12 dari kolom month
  errors: string[]
  warnings: string[]
  swappedDates: number // sel tanggal Excel yang hari-bulannya ditukar
}

export type ParsedReport = {
  missing: string[] // label kolom wajib yang tidak ditemukan
  extra: string[] // header di file yang tidak dikenal (diabaikan)
  rows: ReportRow[]
  skippedNoFab: number // baris berisi data tapi tanpa FAB No. (dilewati)
}

// "FAB No." -> "fab_no", "CPE Status" -> "cpe_status", " Service Activation Date " -> "service_activation_date"
export function normalizeHeader(raw: unknown): string {
  return String(raw ?? "")
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

// Angka panjang dari Excel (number) -> teks utuh tanpa notasi ilmiah
function numberToText(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return n.toFixed(0)
  return String(n)
}

export function toText(v: unknown): string | null {
  if (v == null) return null
  if (typeof v === "number") return Number.isFinite(v) ? numberToText(v) : null
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  const s = String(v).replace(/^'/, "").trim()
  return s === "" ? null : s
}

// SN modem: trim, tanpa spasi, huruf besar (sama dengan normalizeSn di lib/imei)
export function toSn(v: unknown): string | null {
  const s = toCode(v)
  return s == null ? null : s.toUpperCase()
}

// Kode (FAB, SN, IMSI, msisdn, kode sales): tanpa spasi sama sekali
export function toCode(v: unknown): string | null {
  const s = toText(v)
  return s == null ? null : s.replace(/\s+/g, "") || null
}

function ymd(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

// Hasil: "YYYY-MM-DD", null (kosong), atau undefined (tidak terbaca)
export function toDate(v: unknown): string | null | undefined {
  if (v == null || v === "") return null
  if (v instanceof Date) {
    return isNaN(v.getTime()) ? undefined : (ymd(v.getFullYear(), v.getMonth() + 1, v.getDate()) ?? undefined)
  }
  if (typeof v === "number") {
    // Serial Excel (sistem 1900): hari sejak 1899-12-30
    if (!Number.isFinite(v) || v < 1 || v > 80000) return undefined
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000)
    return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()) ?? undefined
  }
  const s = String(v).trim()
  if (s === "") return null
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)
  if (m) return ymd(+m[1], +m[2], +m[3]) ?? undefined
  // Format laporan MyRepublic: d/m/yyyy (hari dulu)
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?!\d)/.exec(s)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    return ymd(y, +m[2], +m[1]) ?? undefined
  }
  // Teks serial ("46327")
  if (/^\d{4,5}(\.\d+)?$/.test(s)) return toDate(Number(s))
  return undefined
}

// Sel bertipe tanggal Excel (serial number atau Date): tanggal yang terbaca Excel lalu
// ditukar hari dan bulannya. status "invalid" kalau penukaran tidak menghasilkan tanggal sah
// (hari > 12): tanggal aslinya dipakai. "same" kalau hari = bulan.
export function excelDateSwapped(
  v: number | Date
): { date: string; status: "swapped" | "same" | "invalid" } | undefined {
  const base = toDate(v)
  if (!base) return undefined
  const [y, m, d] = base.split("-").map(Number)
  const swapped = ymd(y, d, m)
  if (!swapped) return { date: base, status: "invalid" }
  return { date: swapped, status: swapped === base ? "same" : "swapped" }
}

// Hasil: bilangan bulat, null (kosong), atau undefined (tidak terbaca)
export function toInt(v: unknown): number | null | undefined {
  if (v == null || v === "") return null
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : undefined
  let s = String(v)
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s+/g, "")
  if (s === "" || s === "-") return null
  // 127.650 / 1.250.000 / 127,650 (pemisah ribuan)
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""))
  // 127650 / 127650,00 / 127650.5
  if (/^-?\d+([.,]\d+)?$/.test(s)) {
    s = s.replace(",", ".")
    return Math.round(Number(s))
  }
  return undefined
}

const MONTH_PREFIX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  mei: 5,
  may: 5,
  jun: 6,
  jul: 7,
  agu: 8,
  agt: 8,
  aug: 8,
  sep: 9,
  okt: 10,
  oct: 10,
  nov: 11,
  des: 12,
  dec: 12,
}

export const MONTH_NAME_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
]

// "November", "Nov 2026", "11", "2026-11" -> 11
export function toMonth(v: unknown): number | null | undefined {
  if (v == null || v === "") return null
  if (typeof v === "number") return Number.isInteger(v) && v >= 1 && v <= 12 ? v : undefined
  const s = String(v).trim().toLowerCase()
  if (s === "") return null
  const word = /^[a-z]+/.exec(s)?.[0]
  if (word && word.length >= 3) return MONTH_PREFIX[word.slice(0, 3)] ?? undefined
  const iso = /^\d{4}[-/](\d{1,2})$/.exec(s)
  if (iso) return +iso[1] >= 1 && +iso[1] <= 12 ? +iso[1] : undefined
  if (/^\d{1,2}$/.test(s)) return +s >= 1 && +s <= 12 ? +s : undefined
  return undefined
}

// rows: hasil XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null })
export function parseReport(rows: unknown[][]): ParsedReport {
  const headerIdx = rows.findIndex((r) => Array.isArray(r) && r.some((c) => toText(c) != null))
  if (headerIdx < 0) return { missing: REPORT_COLUMNS.map((c) => c.label), extra: [], rows: [], skippedNoFab: 0 }

  const header = rows[headerIdx].map(normalizeHeader)
  const colIndex = new Map<string, number>()
  const extra: string[] = []
  header.forEach((h, i) => {
    if (!h) return
    const spec = REPORT_COLUMNS.find((c) => c.key === h || c.aliases?.includes(h))
    if (spec && !colIndex.has(spec.key)) colIndex.set(spec.key, i)
    else if (!spec) extra.push(String(rows[headerIdx][i]).trim())
  })
  const missing = REPORT_COLUMNS.filter((c) => !colIndex.has(c.key)).map((c) => c.label)

  const out: ReportRow[] = []
  const seenFab = new Set<string>()
  const seenSub = new Set<string>()
  let skippedNoFab = 0

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const raw = rows[r] ?? []
    if (!raw.some((c) => toText(c) != null)) continue // baris kosong

    const errors: string[] = []
    const warnings: string[] = []
    let swappedDates = 0
    const sub: Record<string, string | null> = {}
    const bill: Record<string, string | number | null> = {}
    let month: number | null = null

    for (const spec of REPORT_COLUMNS) {
      const idx = colIndex.get(spec.key)
      const v = idx == null ? null : raw[idx]
      let value: string | number | null
      switch (spec.type) {
        case "code":
          value = toCode(v)
          break
        case "sn":
          value = toSn(v)
          break
        case "text":
          value = toText(v)
          break
        case "date": {
          if (typeof v === "number" || v instanceof Date) {
            const x = excelDateSwapped(v)
            if (!x) {
              errors.push(`${spec.label} "${toText(v)}" bukan tanggal`)
              value = null
            } else {
              if (x.status === "swapped") swappedDates++
              else if (x.status === "invalid")
                warnings.push(`${spec.label} ${x.date}: hari dan bulan tidak bisa ditukar, dipakai apa adanya`)
              value = x.date
            }
            break
          }
          const d = toDate(v)
          if (d === undefined) errors.push(`${spec.label} "${toText(v)}" bukan tanggal (format d/m/yy)`)
          value = d ?? null
          break
        }
        case "int": {
          const n = toInt(v)
          if (n === undefined) errors.push(`${spec.label} "${toText(v)}" bukan angka`)
          value = n ?? null
          break
        }
        case "month": {
          const m = toMonth(v)
          if (m === undefined) errors.push(`month "${toText(v)}" tidak dikenali`)
          month = m ?? null
          value = toText(v)
          break
        }
      }
      if (spec.target?.table === "sub") sub[spec.target.column] = value as string | null
      else if (spec.target?.table === "bill") bill[spec.target.column] = value
    }

    const fab = sub.fab_no
    if (!fab) {
      skippedNoFab++
      continue
    }
    if (seenFab.has(fab)) errors.push(`FAB No. ${fab} dobel di file`)
    else seenFab.add(fab)
    const subId = sub.subscription_id
    if (subId) {
      if (seenSub.has(subId)) errors.push(`subscription_id ${subId} dobel di file`)
      else seenSub.add(subId)
    }

    out.push({
      rowNo: r + 1,
      sub: { ...(sub as unknown as SubscriptionRow), fab_no: fab ?? "" },
      bill: bill as unknown as BillingRow,
      month,
      errors,
      warnings,
      swappedDates,
    })
  }

  return { missing, extra, rows: out, skippedNoFab }
}

// Tahun yang paling mungkin untuk periode laporan: tahun terbanyak dari tanggal order/aktivasi
export function guessYear(rows: ReportRow[]): number | null {
  const count = new Map<number, number>()
  for (const r of rows) {
    for (const d of [r.sub.activation_date, r.sub.service_activation_date, r.sub.order_date]) {
      if (d) {
        const y = +d.slice(0, 4)
        count.set(y, (count.get(y) ?? 0) + 1)
      }
    }
  }
  let best: number | null = null
  let max = 0
  for (const [y, n] of count) if (n > max) [best, max] = [y, n]
  return best
}

// Bulan terbanyak dari kolom month
export function guessMonth(rows: ReportRow[]): number | null {
  const count = new Map<number, number>()
  for (const r of rows) if (r.month) count.set(r.month, (count.get(r.month) ?? 0) + 1)
  let best: number | null = null
  let max = 0
  for (const [m, n] of count) if (n > max) [best, max] = [m, n]
  return best
}

// Peringatan pratinjau (tidak menghalangi simpan): activation_date di luar bulan laporan.
// period: "YYYY-MM"
export function rowWarnings(row: ReportRow, period: string): string[] {
  const out = [...row.warnings]
  const act = row.sub.activation_date
  if (period && act && act.slice(0, 7) !== period) {
    out.push(`activation_date ${act} di luar bulan laporan`)
  }
  return out
}

// Sheet yang namanya cocok dengan bulan (contoh "Oktober" untuk 10). null kalau tidak ada.
export function sheetForMonth(sheetNames: string[], month: number | null): string | null {
  if (!month) return null
  return sheetNames.find((n) => toMonth(n.trim()) === month) ?? null
}
