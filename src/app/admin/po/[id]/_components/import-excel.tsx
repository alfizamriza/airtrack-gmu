"use client"

import * as React from "react"
import { Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { SN_PATTERN, isValidImei, normalizeCode, normalizeSn } from "@/lib/imei"
import { formatNumber } from "@/lib/format"
import { importDevices, type ImportRowResult } from "../../actions"

type ParsedRow = { row: number; sn: string; imei: string; problem?: string }

const MAX_ROWS = 2000

function cellText(v: unknown): string {
  if (v == null) return ""
  // Angka panjang dari Excel (SN/IMEI) diubah ke teks tanpa notasi ilmiah
  if (typeof v === "number") return Number.isInteger(v) ? BigInt(v).toString() : String(v)
  return String(v)
}

// Cari kolom SN dan IMEI dari baris judul. Kalau tidak ada judul, anggap kolom A = SN, B = IMEI.
function detectColumns(header: unknown[]): { sn: number; imei: number; hasHeader: boolean } {
  const names = header.map((h) => cellText(h).toLowerCase())
  const sn = names.findIndex((n) => /\b(sn|serial|serial number|s\/n|no\.? ?seri)\b/.test(n))
  const imei = names.findIndex((n) => n.includes("imei"))
  if (sn >= 0) return { sn, imei, hasHeader: true }
  return { sn: 0, imei: 1, hasHeader: false }
}

function validate(rows: ParsedRow[]): ParsedRow[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    if (!r.sn) return { ...r, problem: "SN kosong" }
    if (!SN_PATTERN.test(r.sn)) return { ...r, problem: "Format SN tidak valid" }
    if (r.imei && !isValidImei(r.imei)) return { ...r, problem: "IMEI tidak valid (15 digit + Luhn)" }
    const first = seen.get(r.sn)
    if (first) return { ...r, problem: `SN dobel dengan baris ${first}` }
    seen.set(r.sn, r.row)
    return r
  })
}

async function parseFile(file: File): Promise<ParsedRow[]> {
  const XLSX = await import("xlsx")
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  if (!sheet) return []
  const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, blankrows: false })
  if (table.length === 0) return []
  const cols = detectColumns(table[0] ?? [])
  const start = cols.hasHeader ? 1 : 0
  const rows: ParsedRow[] = []
  for (let i = start; i < table.length; i++) {
    const line = table[i] ?? []
    const sn = normalizeSn(cellText(line[cols.sn]))
    const imei = cols.imei >= 0 ? normalizeCode(cellText(line[cols.imei])) : ""
    if (!sn && !imei) continue
    rows.push({ row: i + 1, sn, imei })
  }
  return validate(rows)
}

async function downloadTemplate() {
  const XLSX = await import("xlsx")
  const ws = XLSX.utils.aoa_to_sheet([
    ["SN", "IMEI"],
    ["323961966677", "490154203237518"],
  ])
  // Kolom teks supaya angka panjang dan nol di depan tidak berubah
  ws["!cols"] = [{ wch: 20 }, { wch: 20 }]
  for (const ref of ["A2", "B2"]) {
    if (ws[ref]) ws[ref].z = "@"
  }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "Modem")
  XLSX.writeFile(wb, "contoh-impor-modem.xlsx")
}

export function ImportExcel({
  batchId,
  materialId,
  disabled,
  onDone,
}: {
  batchId: number
  materialId: string
  disabled?: boolean
  onDone: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [fileName, setFileName] = React.useState<string>()
  const [rows, setRows] = React.useState<ParsedRow[]>([])
  const [parsing, setParsing] = React.useState(false)
  const [parseError, setParseError] = React.useState<string>()
  const [importing, startImport] = React.useTransition()
  const [result, setResult] = React.useState<{ results: ImportRowResult[]; success: number; failed: number }>()
  const inputRef = React.useRef<HTMLInputElement>(null)

  const valid = rows.filter((r) => !r.problem)
  const invalid = rows.filter((r) => r.problem)

  function resetAll() {
    setFileName(undefined)
    setRows([])
    setParseError(undefined)
    setResult(undefined)
    if (inputRef.current) inputRef.current.value = ""
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setResult(undefined)
    setParseError(undefined)
    setFileName(file.name)
    setParsing(true)
    try {
      const parsed = await parseFile(file)
      if (parsed.length === 0) setParseError("File tidak berisi baris SN. Periksa sheet pertama.")
      else if (parsed.length > MAX_ROWS)
        setParseError(`File berisi ${formatNumber(parsed.length)} baris. Maksimal ${formatNumber(MAX_ROWS)} baris per impor.`)
      setRows(parsed)
    } catch {
      setParseError("File tidak bisa dibaca. Pakai format .xlsx, .xls, atau .csv.")
      setRows([])
    } finally {
      setParsing(false)
    }
  }

  function runImport() {
    startImport(async () => {
      const r = await importDevices({
        batch_id: batchId,
        material_id: materialId,
        rows: valid.map(({ sn, imei }) => ({ sn, imei })),
      })
      if (!r.ok || !r.data) {
        toast.error(r.message ?? "Impor gagal. Coba lagi.")
        return
      }
      // Baris yang sudah ditolak di client ikut dilaporkan
      const clientFailed: ImportRowResult[] = invalid.map((x) => ({
        row: x.row,
        sn: x.sn,
        ok: false,
        message: x.problem,
      }))
      // Nomor baris dari server dihitung ulang ke nomor baris asli di Excel
      const serverResults = r.data.results.map((res, i) => ({ ...res, row: valid[i]?.row ?? res.row }))
      const all = [...serverResults, ...clientFailed].sort((a, b) => a.row - b.row)
      setResult({ results: all, success: r.data.success, failed: all.length - r.data.success })
      toast.success(r.message)
      onDone()
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (importing) return
        setOpen(o)
      }}
      onOpenChangeComplete={(o) => {
        if (!o) resetAll()
      }}
    >
      <DialogTrigger render={<Button variant="outline" className="w-full" disabled={disabled} />}>
        <FileSpreadsheet /> Impor dari Excel
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Impor SN dan IMEI dari Excel</DialogTitle>
          <DialogDescription>
            Sheet pertama, kolom berjudul <span className="font-mono">SN</span> dan{" "}
            <span className="font-mono">IMEI</span> (IMEI boleh kosong). Format kolom sebagai Teks
            supaya angka tidak berubah. Material mengikuti pilihan di halaman scan.
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={parsing || importing}>
                {parsing ? <Loader2 className="animate-spin" /> : <Upload />}
                {fileName ? "Ganti file" : "Pilih file"}
              </Button>
              <Button variant="ghost" onClick={() => void downloadTemplate()}>
                <Download /> Unduh contoh file
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </div>

            {fileName ? (
              <p className="flex items-center gap-2 text-sm text-ink">
                <FileSpreadsheet className="size-4 text-muted-foreground" />
                <span className="truncate">{fileName}</span>
              </p>
            ) : null}
            {parseError ? (
              <p role="alert" className="rounded-xl bg-danger px-3.5 py-2.5 text-sm text-danger-foreground">
                {parseError}
              </p>
            ) : null}

            {rows.length > 0 && !parseError ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="neutral">{formatNumber(rows.length)} baris</Badge>
                  <Badge variant="success">{formatNumber(valid.length)} siap diimpor</Badge>
                  {invalid.length ? <Badge variant="danger">{formatNumber(invalid.length)} bermasalah</Badge> : null}
                </div>
                <div className="max-h-72 overflow-auto rounded-2xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card">
                      <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Baris</th>
                        <th className="px-3 py-2 font-medium">SN</th>
                        <th className="px-3 py-2 font-medium">IMEI</th>
                        <th className="px-3 py-2 font-medium">Cek</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 200).map((r) => (
                        <tr key={r.row} className="border-b border-border last:border-0">
                          <td className="px-3 py-2 text-muted-foreground tabular-nums">{r.row}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{r.sn || "-"}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{r.imei || "-"}</td>
                          <td className="px-3 py-2">
                            {r.problem ? (
                              <span className="text-[13px] text-danger-foreground">{r.problem}</span>
                            ) : (
                              <span className="text-[13px] text-success-foreground">OK</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rows.length > 200 ? (
                    <p className="px-3 py-2 text-[13px] text-muted-foreground">
                      Menampilkan 200 baris pertama dari {formatNumber(rows.length)}.
                    </p>
                  ) : null}
                </div>
                {invalid.length ? (
                  <p className="text-[13px] text-muted-foreground">
                    Baris bermasalah dilewati dan tercantum di ringkasan setelah impor.
                  </p>
                ) : null}
              </>
            ) : null}

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" disabled={importing} />}>Batal</DialogClose>
              <Button onClick={runImport} disabled={importing || valid.length === 0 || !!parseError || !materialId}>
                {importing ? <Loader2 className="animate-spin" /> : <Upload />}
                {importing ? "Mengimpor…" : `Impor ${formatNumber(valid.length)} baris`}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">{formatNumber(result.success)} berhasil</Badge>
              {result.failed ? <Badge variant="danger">{formatNumber(result.failed)} gagal</Badge> : null}
            </div>
            {result.failed ? (
              <div className="max-h-72 overflow-auto rounded-2xl border border-border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Baris</th>
                      <th className="px-3 py-2 font-medium">SN</th>
                      <th className="px-3 py-2 font-medium">Alasan gagal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.results
                      .filter((r) => !r.ok)
                      .map((r) => (
                        <tr key={`${r.row}-${r.sn}`} className="border-b border-border last:border-0">
                          <td className="px-3 py-2 text-muted-foreground tabular-nums">{r.row}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{r.sn || "-"}</td>
                          <td className="px-3 py-2 text-[13px] text-danger-foreground">{r.message}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground">Semua baris berhasil masuk ke gudang.</p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={resetAll}>
                <X /> Impor file lain
              </Button>
              <DialogClose render={<Button />}>Selesai</DialogClose>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
