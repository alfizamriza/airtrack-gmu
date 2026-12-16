"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Layers, Loader2, RefreshCw, Upload } from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField } from "@/components/form/select-field"
import { formatNumber } from "@/lib/format"
import { RECON_TYPE_LABEL, RECON_TYPES } from "@/lib/recon"
import { IMPORT_CHUNK } from "@/lib/validations/report"
import {
  MONTH_NAME_ID,
  guessMonth,
  guessYear,
  parseReport,
  rowWarnings,
  sheetForMonth,
  type ParsedReport,
  type ReportRow,
} from "@/lib/report-import"
import { finishImport, importChunk, previewReport, startImport, type ImportSummary } from "../actions"

const PREVIEW_CHUNK = 1000
const MAX_ROWS = 20000

type Preview = { existing: Set<string>; billed: Set<string> }
type Sheet = { name: string; report: ParsedReport }
type Phase = "idle" | "parsing" | "ready" | "saving" | "done"
// Rencana "Impor semua sheet": satu sheet = satu bulan laporan = satu riwayat impor
type BulkItem = { name: string; month: string; valid: ReportRow[]; problems: number }
type BulkResult = { name: string; month: string; rows: number; summary: ImportSummary }

// Bulan laporan satu sheet: kolom month + tahun terbanyak di tanggal order/aktivasi. "YYYY-MM" atau "".
function sheetMonth(sheet: Sheet): string {
  const m = guessMonth(sheet.report.rows)
  const y = guessYear(sheet.report.rows)
  return m && y ? `${y}-${String(m).padStart(2, "0")}` : ""
}

function monthLabel(month: string): string {
  const m = Number(month.slice(5, 7))
  return m ? `${MONTH_NAME_ID[m - 1]} ${month.slice(0, 4)}` : month
}

// Gabungan ringkasan beberapa impor
function mergeSummaries(list: ImportSummary[]): ImportSummary {
  const issues: ImportSummary["issues"] = {}
  const cities = new Map<string, number>()
  for (const s of list) {
    for (const t of RECON_TYPES) if (s.issues[t]) issues[t] = (issues[t] ?? 0) + (s.issues[t] ?? 0)
    for (const c of s.unmappedCities) cities.set(c.city, (cities.get(c.city) ?? 0) + c.count)
  }
  return {
    total: list.reduce((a, s) => a + s.total, 0),
    matched: list.reduce((a, s) => a + s.matched, 0),
    issues,
    legacy: list.reduce((a, s) => a + s.legacy, 0),
    legacyNoSales: list.reduce((a, s) => a + s.legacyNoSales, 0),
    legacyUnknownCpe: list.reduce((a, s) => a + s.legacyUnknownCpe, 0),
    closed: list.reduce((a, s) => a + s.closed, 0),
    pickups: list.reduce((a, s) => a + s.pickups, 0),
    pickupsCancelled: list.reduce((a, s) => a + s.pickupsCancelled, 0),
    reminders: list.reduce((a, s) => a + s.reminders, 0),
    unmappedCities: [...cities].map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count),
  }
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "danger" | "muted" }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-tint/50 p-4">
      <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
      <span
        className={cn(
          "text-3xl font-semibold tracking-tight tabular-nums",
          tone === "danger" && value > 0 ? "text-danger-foreground" : "text-ink"
        )}
      >
        {formatNumber(value)}
      </span>
    </div>
  )
}

// Kesalahan per baris + cek kolom month terhadap bulan yang dipilih
function rowErrors(row: ReportRow, periodMonth: number | null): string[] {
  if (row.month && periodMonth && row.month !== periodMonth) {
    return [
      ...row.errors,
      `month ${row.bill.month_label} tidak sama dengan bulan laporan (${MONTH_NAME_ID[periodMonth - 1]})`,
    ]
  }
  return row.errors
}

export function ImportPanel() {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [phase, setPhase] = React.useState<Phase>("idle")
  const [fileName, setFileName] = React.useState("")
  const [sheets, setSheets] = React.useState<Sheet[]>([])
  const [sheetName, setSheetName] = React.useState("")
  const report = sheets.find((s) => s.name === sheetName)?.report ?? null
  const [month, setMonth] = React.useState("") // YYYY-MM
  const [preview, setPreview] = React.useState<Preview | null>(null)
  const [previewing, setPreviewing] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [progress, setProgress] = React.useState({ done: 0, total: 0 })
  const [batchId, setBatchId] = React.useState<number | null>(null)
  const [summary, setSummary] = React.useState<ImportSummary | null>(null)
  // Opsi pelanggan lama: SN di stok yang belum punya penjualan dibuatkan pelanggan legacy
  const [createLegacy, setCreateLegacy] = React.useState(false)
  const previewToken = React.useRef(0)
  // Impor semua sheet: hasil per sheet. Sheet yang sudah selesai dilewati saat tombol ditekan lagi.
  const [bulkResults, setBulkResults] = React.useState<BulkResult[]>([])
  const [bulkCurrent, setBulkCurrent] = React.useState("")

  const periodMonth = month ? Number(month.slice(5, 7)) : null
  const period = month ? `${month}-01` : ""

  const rows = report?.rows ?? []
  const checked = rows.map((r) => ({ row: r, errors: rowErrors(r, periodMonth) }))
  const valid = checked.filter((c) => c.errors.length === 0).map((c) => c.row)
  const problems = checked.filter((c) => c.errors.length > 0)
  const warned = month
    ? valid.map((row) => ({ row, warnings: rowWarnings(row, month) })).filter((w) => w.warnings.length > 0)
    : []
  const swappedDates = rows.reduce((a, r) => a + r.swappedDates, 0)
  const updated = preview ? valid.filter((r) => preview.existing.has(r.sub.fab_no)).length : 0
  const billed = preview ? valid.filter((r) => preview.billed.has(r.sub.fab_no)).length : 0
  const headerOk = !!report && report.missing.length === 0

  // Rencana impor semua sheet, urut dari bulan terlama. Kosong kalau ada sheet yang tidak bisa diimpor.
  const bulkPlan: BulkItem[] = React.useMemo(() => {
    const usable = sheets.filter((x) => x.report.rows.length > 0)
    if (usable.length < 2 || usable.some((x) => x.report.missing.length > 0)) return []
    const items = usable.map((x) => {
      const m = sheetMonth(x)
      const pm = m ? Number(m.slice(5, 7)) : null
      const rowsChecked = x.report.rows.map((r) => rowErrors(r, pm))
      return {
        name: x.name,
        month: m,
        valid: x.report.rows.filter((_, i) => rowsChecked[i].length === 0),
        problems: rowsChecked.filter((e) => e.length > 0).length,
      }
    })
    if (items.some((x) => !x.month)) return []
    // Dua sheet dengan bulan yang sama: tidak jelas mana yang benar, impor satu per satu
    if (new Set(items.map((x) => x.month)).size !== items.length) return []
    return items.sort((a, b) => a.month.localeCompare(b.month))
  }, [sheets])
  const bulkDone = new Set(bulkResults.map((r) => r.name))

  async function runPreview(list: ReportRow[], p: string) {
    if (!p || list.length === 0) return setPreview(null)
    const token = ++previewToken.current
    setPreviewing(true)
    const existing = new Set<string>()
    const billedSet = new Set<string>()
    const fabs = list.map((r) => r.sub.fab_no).filter(Boolean)
    for (let i = 0; i < fabs.length; i += PREVIEW_CHUNK) {
      const r = await previewReport({ period: p, fabs: fabs.slice(i, i + PREVIEW_CHUNK) })
      if (token !== previewToken.current) return
      if (!r.ok || !r.data) {
        setPreviewing(false)
        setError(r.message ?? "Pratinjau gagal dimuat.")
        return
      }
      r.data.existing.forEach((f) => existing.add(f))
      r.data.billed.forEach((f) => billedSet.add(f))
    }
    setPreview({ existing, billed: billedSet })
    setPreviewing(false)
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError(undefined)
    setSummary(null)
    setBatchId(null)
    setPreview(null)
    setBulkResults([])
    setPhase("parsing")
    setFileName(file.name)
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" })
      // Satu file bisa berisi beberapa sheet bulanan: semua dibaca, satu dipilih
      const list: Sheet[] = []
      for (const name of wb.SheetNames) {
        const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null })
        const parsed = parseReport(raw)
        if (parsed.rows.length > MAX_ROWS) {
          throw new Error(
            `Sheet ${name} berisi lebih dari ${formatNumber(MAX_ROWS)} baris. Pecah per bulan atau per area.`
          )
        }
        list.push({ name, report: parsed })
      }
      const usable = list.filter((x) => x.report.rows.length > 0)
      if (usable.length === 0) throw new Error("Tidak ada sheet yang berisi data.")
      // Default: sheet yang namanya cocok dengan bulan dipilih, kalau tidak ada sheet terakhir yang berisi data
      const byMonth = sheetForMonth(
        usable.map((x) => x.name),
        month ? Number(month.slice(5, 7)) : null
      )
      const chosen = usable.find((x) => x.name === byMonth) ?? usable[usable.length - 1]
      setSheets(list)
      selectSheet(chosen, month)
    } catch (err) {
      setSheets([])
      setSheetName("")
      setPhase("idle")
      setError(
        err instanceof Error ? `File gagal dibaca. ${err.message}` : "File gagal dibaca. Pastikan formatnya .xlsx."
      )
    }
  }

  // Pilih sheet: bulan laporan ditebak dari kolom month + tahun terbanyak di tanggal order/aktivasi
  function selectSheet(sheet: Sheet, fallbackMonth: string) {
    setSheetName(sheet.name)
    setPreview(null)
    setBatchId(null)
    const m = guessMonth(sheet.report.rows)
    const y = guessYear(sheet.report.rows)
    const guessed = m && y ? `${y}-${String(m).padStart(2, "0")}` : fallbackMonth
    setMonth(guessed)
    setPhase("ready")
    if (sheet.report.missing.length === 0) void runPreview(sheet.report.rows, guessed ? `${guessed}-01` : "")
  }

  function onSheet(name: string) {
    const sheet = sheets.find((s) => s.name === name)
    if (sheet) selectSheet(sheet, month)
  }

  function onMonth(v: string) {
    setMonth(v)
    // Pindah ke sheet bulan itu kalau ada
    const match = sheetForMonth(
      sheets.filter((s) => s.report.rows.length > 0).map((s) => s.name),
      v ? Number(v.slice(5, 7)) : null
    )
    const sheet = match && match !== sheetName ? sheets.find((s) => s.name === match) : null
    if (sheet) {
      setSheetName(sheet.name)
      setBatchId(null)
      if (sheet.report.missing.length === 0) void runPreview(sheet.report.rows, v ? `${v}-01` : "")
      return
    }
    if (report && headerOk) void runPreview(report.rows, v ? `${v}-01` : "")
  }

  async function save() {
    if (!period || valid.length === 0) return
    setPhase("saving")
    setError(undefined)
    setProgress({ done: 0, total: valid.length })

    let id = batchId
    if (!id) {
      const s = await startImport({ file_name: fileName, period })
      if (!s.ok || !s.data) {
        setPhase("ready")
        return setError(s.message ?? "Impor gagal dimulai.")
      }
      id = s.data.id
      setBatchId(id)
    }

    for (let i = 0; i < valid.length; i += IMPORT_CHUNK) {
      const chunk = valid.slice(i, i + IMPORT_CHUNK)
      const r = await importChunk({ batch_id: id, period, rows: chunk.map((c) => ({ sub: c.sub, bill: c.bill })) })
      if (!r.ok) {
        setPhase("ready")
        setError(
          `${r.message} (baris Excel ${chunk[0].rowNo}–${chunk[chunk.length - 1].rowNo}). ${formatNumber(i)} baris sebelumnya sudah tersimpan.`
        )
        return
      }
      setProgress({ done: i + chunk.length, total: valid.length })
    }
    await reconcile(id)
  }

  async function reconcile(id: number) {
    setPhase("saving")
    const f = await finishImport({ batch_id: id, create_legacy: createLegacy })
    if (!f.ok || !f.data) {
      setPhase("ready")
      return setError(f.message ?? "Pencocokan gagal.")
    }
    setSummary(f.data)
    setPhase("done")
    toast.success(
      `${formatNumber(valid.length)} baris tersimpan, ${formatNumber(f.data.matched)} cocok` +
        (f.data.legacy > 0 ? `, ${formatNumber(f.data.legacy)} pelanggan lama dibuat.` : ".")
    )
    router.refresh()
  }

  // Impor semua sheet berurutan dari bulan terlama, supaya data langganan terakhir yang tersimpan adalah yang terbaru
  async function saveAll() {
    if (bulkPlan.length === 0) return
    setPhase("saving")
    setError(undefined)
    const results = [...bulkResults]
    for (const item of bulkPlan) {
      if (results.some((r) => r.name === item.name)) continue
      if (item.valid.length === 0) continue
      setBulkCurrent(item.name)
      setProgress({ done: 0, total: item.valid.length })
      const p = `${item.month}-01`
      const fail = (msg: string) => {
        setBulkResults(results)
        setBulkCurrent("")
        setPhase("ready")
        setError(
          `Sheet ${item.name}: ${msg}` +
            (results.length ? ` Sheet yang sudah selesai: ${results.map((r) => r.name).join(", ")}.` : "") +
            " Tekan Impor semua sheet lagi untuk melanjutkan."
        )
      }

      const s = await startImport({ file_name: `${fileName.slice(0, 160)} (${item.name.slice(0, 30)})`, period: p })
      if (!s.ok || !s.data) return fail(s.message ?? "Impor gagal dimulai.")
      const id = s.data.id

      for (let i = 0; i < item.valid.length; i += IMPORT_CHUNK) {
        const chunk = item.valid.slice(i, i + IMPORT_CHUNK)
        const r = await importChunk({ batch_id: id, period: p, rows: chunk.map((c) => ({ sub: c.sub, bill: c.bill })) })
        if (!r.ok) return fail(`${r.message} (baris Excel ${chunk[0].rowNo}–${chunk[chunk.length - 1].rowNo}).`)
        setProgress({ done: i + chunk.length, total: item.valid.length })
      }

      const f = await finishImport({ batch_id: id, create_legacy: createLegacy })
      if (!f.ok || !f.data) return fail(f.message ?? "Pencocokan gagal.")
      results.push({ name: item.name, month: item.month, rows: item.valid.length, summary: f.data })
      setBulkResults([...results])
    }

    setBulkCurrent("")
    setSummary(mergeSummaries(results.map((r) => r.summary)))
    setPhase("done")
    const rowsSaved = results.reduce((a, r) => a + r.rows, 0)
    toast.success(`${formatNumber(results.length)} sheet, ${formatNumber(rowsSaved)} baris tersimpan.`)
    router.refresh()
  }

  function reset() {
    setPhase("idle")
    setSheets([])
    setSheetName("")
    setPreview(null)
    setSummary(null)
    setBatchId(null)
    setBulkResults([])
    setBulkCurrent("")
    setFileName("")
    setError(undefined)
  }

  const saving = phase === "saving"
  const issueTotal = summary ? Object.values(summary.issues).reduce((a, b) => a + (b ?? 0), 0) : 0

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <section
        aria-label="Unggah laporan"
        className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6"
      >
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px] md:items-end">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">File laporan MyRepublic (.xlsx)</span>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              onChange={onFile}
              disabled={saving || phase === "parsing"}
              aria-label="Pilih file laporan"
            />
            <Button
              type="button"
              variant="outline"
              className="justify-start"
              disabled={saving || phase === "parsing"}
              onClick={() => inputRef.current?.click()}
            >
              {phase === "parsing" ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
              <span className="truncate">{fileName || "Pilih file"}</span>
            </Button>
          </div>
          <Field id="report-month" label="Bulan laporan" hint="Terisi otomatis dari kolom month.">
            <Input
              id="report-month"
              type="month"
              value={month}
              onChange={(e) => onMonth(e.target.value)}
              disabled={saving || !report}
            />
          </Field>
        </div>

        {sheets.length > 1 ? (
          <Field
            id="report-sheet"
            label="Sheet"
            hint="Otomatis pindah ke sheet yang namanya cocok dengan bulan laporan."
          >
            <SelectField
              id="report-sheet"
              name="sheet"
              options={sheets.map((x) => ({
                value: x.name,
                label: `${x.name} · ${formatNumber(x.report.rows.length)} baris`,
              }))}
              value={sheetName}
              onValueChange={onSheet}
              disabled={saving}
            />
          </Field>
        ) : null}

        {report && report.missing.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-2xl bg-danger px-4 py-3 text-sm text-danger-foreground"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4" /> {report.missing.length} kolom tidak ditemukan. File tidak bisa
              diimpor.
            </span>
            <span>{report.missing.join(", ")}</span>
            <span>Periksa baris judul kolom. Nama boleh beda huruf besar atau spasi, tapi harus kolom yang sama.</span>
          </div>
        ) : null}
        {report && report.extra.length > 0 && headerOk ? (
          <p className="text-[13px] text-muted-foreground">Kolom lain diabaikan: {report.extra.join(", ")}.</p>
        ) : null}

        <FormMessage message={error} />
      </section>

      {report && headerOk && phase !== "done" ? (
        <section
          aria-label="Pratinjau"
          className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Pratinjau</h2>
            {previewing ? (
              <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Memeriksa data lama…
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total baris" value={rows.length} />
            <Stat label="Baru" value={preview ? valid.length - updated : 0} />
            <Stat label="Diperbarui" value={updated} />
            <Stat label="Bermasalah" value={problems.length} tone="danger" />
          </div>
          {billed > 0 && periodMonth ? (
            <p className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
              Tagihan {MONTH_NAME_ID[periodMonth - 1]} untuk {formatNumber(billed)} FAB sudah ada dan akan ditimpa
              dengan data file ini. Tidak ada data yang dobel.
            </p>
          ) : null}

          {swappedDates > 0 || (report?.skippedNoFab ?? 0) > 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {swappedDates > 0
                ? `${formatNumber(swappedDates)} sel tanggal Excel dibaca dengan hari dan bulan ditukar (Excel salah membaca d/m sebagai m/d). `
                : ""}
              {(report?.skippedNoFab ?? 0) > 0
                ? `${formatNumber(report?.skippedNoFab ?? 0)} baris tanpa FAB No. dilewati.`
                : ""}
            </p>
          ) : null}

          {warned.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium text-ink">
                Peringatan (tetap ikut disimpan)
                {warned.length > 100 ? `, 100 pertama dari ${formatNumber(warned.length)}` : ""}
              </h3>
              <ul className="flex max-h-56 flex-col divide-y divide-border overflow-y-auto rounded-2xl border border-border">
                {warned.slice(0, 100).map(({ row, warnings }) => (
                  <li key={row.rowNo} className="flex gap-3 px-4 py-2.5 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground tabular-nums">Baris {row.rowNo}</span>
                    <span className="w-36 shrink-0 font-mono text-ink tabular-nums">{row.sub.fab_no}</span>
                    <span className="text-warning-foreground">{warnings.join("; ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {problems.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium text-ink">
                Baris bermasalah (tidak ikut disimpan)
                {problems.length > 100 ? `, 100 pertama dari ${formatNumber(problems.length)}` : ""}
              </h3>
              <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-2xl border border-border">
                {problems.slice(0, 100).map(({ row, errors }) => (
                  <li key={row.rowNo} className="flex gap-3 px-4 py-2.5 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground tabular-nums">Baris {row.rowNo}</span>
                    <span className="w-36 shrink-0 font-mono text-ink tabular-nums">{row.sub.fab_no || "-"}</span>
                    <span className="text-danger-foreground">{errors.join("; ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {saving ? (
            <div className="flex flex-col gap-2">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.done}
                aria-label="Progres simpan"
                className="h-2.5 overflow-hidden rounded-full bg-tint"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
                />
              </div>
              <span className="text-[13px] text-muted-foreground tabular-nums">
                {bulkCurrent ? `Sheet ${bulkCurrent}: ` : ""}
                {progress.done < progress.total
                  ? `Menyimpan ${formatNumber(progress.done)} dari ${formatNumber(progress.total)} baris…`
                  : "Mencocokkan SN dengan data modem…"}
              </span>
            </div>
          ) : null}

          {bulkPlan.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-tint/50 p-4">
              <span className="flex items-center gap-2 font-medium text-ink">
                <Layers className="size-4" /> File ini berisi {formatNumber(bulkPlan.length)} sheet bulanan
              </span>
              <span className="text-[13px] text-muted-foreground">
                Impor semua sheet menyimpan tiap sheet sebagai bulan laporannya sendiri, berurutan dari bulan terlama.
                Baris bermasalah tidak ikut disimpan.
              </span>
              <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
                {bulkPlan.map((b) => (
                  <li key={b.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2 text-sm">
                    <span className="w-28 shrink-0 font-medium text-ink">{b.name}</span>
                    <span className="text-muted-foreground">bulan {monthLabel(b.month)}</span>
                    <span className="text-ink tabular-nums">{formatNumber(b.valid.length)} baris</span>
                    {b.problems > 0 ? (
                      <span className="text-danger-foreground tabular-nums">{formatNumber(b.problems)} bermasalah</span>
                    ) : null}
                    {bulkDone.has(b.name) ? (
                      <span className="ml-auto flex items-center gap-1 text-success-foreground">
                        <CheckCircle2 className="size-4" /> Selesai
                      </span>
                    ) : bulkCurrent === b.name ? (
                      <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" /> Proses
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4 has-focus-visible:ring-2 has-focus-visible:ring-primary/30">
            <input
              type="checkbox"
              checked={createLegacy}
              onChange={(e) => setCreateLegacy(e.target.checked)}
              disabled={saving}
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">Buat pelanggan lama untuk SN yang belum punya penjualan</span>
              <span className="text-[13px] text-muted-foreground">
                Untuk data historis. SN yang ada di stok (Aktif) tapi belum diinput sales dibuatkan pelanggan dari
                laporan: nama tersamar, alamat = city, sales dari kode sales (kosong kalau tidak ada akunnya). Tanpa
                pengecualian &quot;belum diinput&quot; dan tanpa follow-up cek instalasi/sapa.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={reset} disabled={saving}>
              Batal
            </Button>
            {batchId && progress.done === progress.total && progress.total > 0 && !saving ? (
              <Button variant="outline" onClick={() => reconcile(batchId)}>
                <RefreshCw /> Cocokkan ulang
              </Button>
            ) : null}
            {bulkPlan.length > 0 ? (
              <Button variant="outline" onClick={saveAll} disabled={saving}>
                {saving && bulkCurrent ? <Loader2 className="animate-spin" /> : <Layers />}
                Impor semua sheet
              </Button>
            ) : null}
            <Button onClick={save} disabled={saving || previewing || !period || valid.length === 0}>
              {saving ? <Loader2 className="animate-spin" /> : <Upload />}
              Simpan {formatNumber(valid.length)} baris
            </Button>
          </div>
        </section>
      ) : null}

      {phase === "done" && summary ? (
        <section role="status" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold tracking-tight text-ink">Impor selesai</h2>
              <p className="text-muted-foreground">
                {formatNumber(bulkResults.length ? bulkResults.reduce((a, r) => a + r.rows, 0) : valid.length)} baris
                dari {fileName} tersimpan
                {bulkResults.length ? ` (${formatNumber(bulkResults.length)} sheet)` : ""}.{" "}
                {formatNumber(summary.matched)} penjualan cocok dan modemnya jadi Aktif.
              </p>
            </div>
          </div>
          {bulkResults.length ? (
            <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
              {bulkResults.map((r) => (
                <li key={r.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="w-28 shrink-0 font-medium text-ink">{r.name}</span>
                  <span className="text-muted-foreground">bulan {monthLabel(r.month)}</span>
                  <span className="text-ink tabular-nums">{formatNumber(r.rows)} baris</span>
                  <span className="text-ink tabular-nums">{formatNumber(r.summary.matched)} cocok</span>
                  {r.summary.legacy > 0 ? (
                    <span className="text-ink tabular-nums">{formatNumber(r.summary.legacy)} pelanggan lama</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {summary.legacy > 0 ? (
            <div className="flex flex-col gap-1 rounded-2xl bg-tint px-4 py-3 text-sm text-ink">
              <span className="font-medium">{formatNumber(summary.legacy)} pelanggan lama dibuat</span>
              {summary.legacyNoSales > 0 ? (
                <span>
                  {formatNumber(summary.legacyNoSales)} belum ada sales (kode sales tidak punya akun).{" "}
                  <Link href="/admin/pelanggan?sales=none" className="font-medium underline">
                    Lihat dan pindahkan ke sales
                  </Link>
                </span>
              ) : null}
              {summary.legacyUnknownCpe > 0 ? (
                <span>{formatNumber(summary.legacyUnknownCpe)} tanpa CPE Status Rent/Buy, dicatat sebagai sewa.</span>
              ) : null}
            </div>
          ) : null}
          {summary.unmappedCities.length > 0 ? (
            <div className="flex flex-col gap-1 rounded-2xl bg-warning px-4 py-3 text-sm text-warning-foreground">
              <span className="font-medium">City tanpa pemetaan area: pelanggan masuk &quot;Tanpa area&quot;</span>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {summary.unmappedCities.map((c) => (
                  <li key={c.city}>
                    {c.city}: {formatNumber(c.count)}
                  </li>
                ))}
              </ul>
              <Link href="/admin/master" className="w-fit font-medium underline">
                Tambah pemetaan di Master
              </Link>
            </div>
          ) : null}
          {summary.pickups > 0 || summary.pickupsCancelled > 0 || summary.reminders > 0 ? (
            <div className="flex flex-col gap-1 rounded-2xl bg-tint px-4 py-3 text-sm text-ink">
              <span className="font-medium">Status layanan dari laporan terbaru</span>
              {summary.pickups > 0 ? (
                <span>
                  {formatNumber(summary.pickups)} modem sewa Dismantle/Disconnected masuk daftar penarikan.{" "}
                  <Link href="/admin/penarikan" className="font-medium underline">
                    Buka Penarikan
                  </Link>
                </span>
              ) : null}
              {summary.pickupsCancelled > 0 ? (
                <span>
                  {formatNumber(summary.pickupsCancelled)} penarikan dibatalkan karena pelanggannya Active lagi.
                </span>
              ) : null}
              {summary.reminders > 0 ? (
                <span>
                  {formatNumber(summary.reminders)} pengingat bayar dibuat untuk sales (Suspended, tidak bayar, atau
                  belum PAID).
                </span>
              ) : null}
            </div>
          ) : null}
          {summary.closed > 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-success px-4 py-3 text-sm text-success-foreground">
              <CheckCircle2 className="size-4 shrink-0" />
              {formatNumber(summary.closed)} pengecualian lama tertutup otomatis karena SN sudah ada di stok atau
              penjualannya sudah diinput.
            </p>
          ) : null}
          {issueTotal > 0 ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-warning px-4 py-3 text-sm text-warning-foreground">
              <span className="font-medium">{formatNumber(issueTotal)} pengecualian baru</span>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {RECON_TYPES.filter((t) => summary.issues[t]).map((t) => (
                  <li key={t}>
                    {RECON_TYPE_LABEL[t]}: {formatNumber(summary.issues[t])}
                  </li>
                ))}
              </ul>
              <Link href="/admin/rekonsiliasi" className="w-fit font-medium underline">
                Buka Rekonsiliasi
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Tidak ada pengecualian baru.</p>
          )}
          <div className="flex justify-end">
            <Button variant="outline" onClick={reset}>
              Impor file lain
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  )
}
