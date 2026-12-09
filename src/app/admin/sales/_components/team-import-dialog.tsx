"use client"

import * as React from "react"
import { FileSpreadsheet, KeyRound, Loader2, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SelectField } from "@/components/form/select-field"
import { CopyButton } from "@/components/copy-button"
import {
  TEAM_IMPORT_MAX,
  TEAM_SHEET_NAME,
  findTeamSheet,
  nameKey,
  parseTeamSheet,
  teamEmail,
  uniqueEmail,
} from "@/lib/team-import"
import { importTeam } from "../actions"
import type { AccountRow, RefOption, TeamImportResult } from "../types"

const CODE_PATTERN = /^\d{4,12}$/

type Row = {
  key: number
  name: string
  areaRaw: string
  areaId: string
  code: string
  include: boolean
  // Sudah ada akun dengan nama sama / nama muncul dua kali di file
  existing: boolean
  duplicate: boolean
}

type Phase = { step: "pick" } | { step: "preview"; fileName: string } | { step: "done"; result: TeamImportResult }

export function TeamImportDialog({
  open,
  onClose,
  areas,
  accounts,
}: {
  open: boolean
  onClose: () => void
  areas: RefOption[]
  accounts: AccountRow[]
}) {
  const [phase, setPhase] = React.useState<Phase>({ step: "pick" })
  const [rows, setRows] = React.useState<Row[]>([])
  const [error, setError] = React.useState<string>()
  const [parsing, setParsing] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  const existingNames = React.useMemo(() => new Set(accounts.map((a) => nameKey(a.full_name))), [accounts])
  const existingCodes = React.useMemo(
    () => new Map(accounts.filter((a) => a.sales_agent_code).map((a) => [a.sales_agent_code!, a.full_name])),
    [accounts]
  )
  const areaByName = React.useMemo(() => new Map(areas.map((a) => [nameKey(a.label), a.value])), [areas])

  function resetAll() {
    setPhase({ step: "pick" })
    setRows([])
    setError(undefined)
    setParsing(false)
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError(undefined)
    setParsing(true)
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" })
      const sheet = findTeamSheet(wb.SheetNames)
      if (!sheet) throw new Error(`Sheet "${TEAM_SHEET_NAME}" tidak ada di file ini.`)
      const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, raw: false, defval: null })
      const parsed = parseTeamSheet(raw)
      if (parsed.error) throw new Error(parsed.error)
      if (parsed.rows.length === 0) throw new Error(`Sheet "${sheet}" tidak berisi nama tim.`)
      if (parsed.rows.length > TEAM_IMPORT_MAX) {
        throw new Error(`Sheet berisi lebih dari ${TEAM_IMPORT_MAX} orang. Pecah menjadi beberapa file.`)
      }
      const seen = new Set<string>()
      setRows(
        parsed.rows.map((r, i) => {
          const key = nameKey(r.name)
          const existing = existingNames.has(key)
          const duplicate = seen.has(key)
          seen.add(key)
          return {
            key: i,
            name: r.name,
            areaRaw: r.area,
            areaId: areaByName.get(nameKey(r.area)) ?? "",
            code: "",
            include: !existing && !duplicate,
            existing,
            duplicate,
          }
        })
      )
      setPhase({ step: "preview", fileName: file.name })
    } catch (err) {
      setError(err instanceof Error ? err.message : "File gagal dibaca. Pastikan formatnya .xlsx.")
    } finally {
      setParsing(false)
    }
  }

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  // Pratinjau email + masalah per baris (server tetap memeriksa ulang)
  const checked = React.useMemo(() => {
    const taken = new Set(accounts.map((a) => a.email?.toLowerCase()).filter((e): e is string => !!e))
    const codeCount = new Map<string, number>()
    for (const r of rows)
      if (r.include && r.code.trim()) codeCount.set(r.code.trim(), (codeCount.get(r.code.trim()) ?? 0) + 1)
    return rows.map((r) => {
      const code = r.code.trim()
      let problem: string | null = null
      if (r.include) {
        if (!r.areaId) problem = "Pilih area."
        else if (code && !CODE_PATTERN.test(code)) problem = "Kode sales berupa 4-12 angka."
        else if (code && existingCodes.has(code)) problem = `Kode dipakai ${existingCodes.get(code)}.`
        else if (code && (codeCount.get(code) ?? 0) > 1) problem = "Kode dipakai dua kali."
      }
      const email = r.include ? uniqueEmail(teamEmail(r.name, code), taken) : null
      if (email) taken.add(email)
      return { ...r, email, problem }
    })
  }, [rows, accounts, existingCodes])

  const included = checked.filter((r) => r.include)
  const problems = included.filter((r) => r.problem).length

  function submit() {
    if (included.length === 0 || problems > 0) return
    startTransition(async () => {
      const res = await importTeam({
        rows: included.map((r) => ({ full_name: r.name, area_id: r.areaId, sales_agent_code: r.code.trim() })),
      })
      if (!res.ok) {
        setError(res.message ?? "Akun gagal dibuat. Coba lagi.")
        return
      }
      setError(undefined)
      if (res.message) toast.success(res.message)
      if (res.data) setPhase({ step: "done", result: res.data })
    })
  }

  const done = phase.step === "done" ? phase.result : null

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !pending) onClose()
      }}
      onOpenChangeComplete={(o) => {
        // Password hanya ditampilkan sekali: dibuang saat dialog ditutup
        if (!o) resetAll()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Impor sales dari Excel</DialogTitle>
          <DialogDescription>
            Dari sheet &quot;{TEAM_SHEET_NAME}&quot; (kolom Nama Tim dan Area). Semua akun mendapat satu password awal
            yang wajib diganti saat login pertama.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-danger px-3.5 py-2.5 text-sm text-danger-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}

        {phase.step === "pick" ? (
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-tint/40 p-8 text-center outline-none focus-within:ring-2 focus-within:ring-primary/30">
            {parsing ? (
              <Loader2 className="size-8 animate-spin text-primary-strong" />
            ) : (
              <FileSpreadsheet className="size-8 text-primary-strong" />
            )}
            <span className="font-medium text-ink">{parsing ? "Membaca file…" : "Pilih file Excel (.xlsx)"}</span>
            <span className="text-sm text-muted-foreground">
              File tidak diunggah; dibaca di browser untuk pratinjau.
            </span>
            <input type="file" accept=".xlsx,.xls" className="sr-only" onChange={onFile} disabled={parsing} />
          </label>
        ) : null}

        {phase.step === "preview" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {phase.fileName} · {rows.length} orang ·{" "}
              <span className="font-medium text-ink">{included.length} dipilih</span>
              {problems > 0 ? <span className="text-danger-foreground"> · {problems} perlu diperbaiki</span> : null}
            </p>
            <p className="text-sm text-muted-foreground">
              Kode sales boleh dikosongkan. Dengan kode, email login = kode@gmu.local; tanpa kode, email =
              nama-tanpa-spasi@gmu.local. Sales bisa login dengan email atau kode salesnya.
            </p>
            <div className="overflow-x-auto rounded-3xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12">
                      <span className="sr-only">Pilih</span>
                    </TableHead>
                    <TableHead>Nama tim</TableHead>
                    <TableHead className="min-w-52">Area</TableHead>
                    <TableHead className="min-w-36">Kode sales (opsional)</TableHead>
                    <TableHead>Email login</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checked.map((r) => (
                    <TableRow key={r.key} className={r.include ? undefined : "opacity-60"}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={r.include}
                          onChange={(e) => update(r.key, { include: e.target.checked })}
                          aria-label={`Buat akun ${r.name}`}
                          className="size-4 accent-primary"
                        />
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-col gap-1">
                          <span className="font-medium text-ink">{r.name}</span>
                          {r.existing ? <Badge variant="neutral">Sudah ada akun</Badge> : null}
                          {r.duplicate ? <Badge variant="neutral">Nama dobel di file</Badge> : null}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-col gap-1">
                          <SelectField
                            id={`ti-area-${r.key}`}
                            name={`area-${r.key}`}
                            options={areas}
                            value={r.areaId}
                            onValueChange={(v) => update(r.key, { areaId: v })}
                            placeholder="Pilih area"
                            invalid={r.include && !r.areaId}
                            disabled={!r.include}
                          />
                          {r.areaRaw && !areaByName.has(nameKey(r.areaRaw)) ? (
                            <span className="text-[13px] text-muted-foreground">Di file: {r.areaRaw}</span>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Input
                          value={r.code}
                          onChange={(e) => update(r.key, { code: e.target.value })}
                          inputMode="numeric"
                          placeholder="7000128"
                          autoComplete="off"
                          className="font-mono tabular-nums"
                          aria-label={`Kode sales ${r.name}`}
                          aria-invalid={!!r.problem && !!r.code.trim()}
                          disabled={!r.include}
                        />
                      </TableCell>
                      <TableCell>
                        {r.email ? <span className="font-mono text-[13px] text-ink">{r.email}</span> : "-"}
                        {r.problem ? (
                          <span className="block text-[13px] text-danger-foreground">{r.problem}</span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={resetAll}>
                Ganti file
              </Button>
              <Button type="button" onClick={submit} disabled={pending || included.length === 0 || problems > 0}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Buat {included.length} akun
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {done ? (
          <div className="flex flex-col gap-4">
            {done.password ? (
              <div className="flex flex-col gap-3 rounded-3xl border border-border bg-warning p-5">
                <p className="flex items-center gap-2 font-medium text-warning-foreground">
                  <KeyRound className="size-5" /> Password awal untuk semua akun baru
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-xl bg-card px-4 py-2 font-mono text-2xl tracking-wider text-ink select-all">
                    {done.password}
                  </span>
                  <CopyButton text={done.password} label="Salin password" successMessage="Password disalin." />
                </div>
                <p className="text-sm text-warning-foreground">
                  Password ini hanya ditampilkan sekali. Catat sekarang dan bagikan ke sales. Sales wajib menggantinya
                  saat login pertama.
                </p>
              </div>
            ) : null}
            {done.created.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-ink">{done.created.length} akun dibuat</h3>
                  <CopyButton
                    text={done.created.map((c) => `${c.name}\t${c.email}`).join("\n")}
                    label="Salin daftar email"
                    successMessage="Daftar email disalin."
                  />
                </div>
                <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
                  {done.created.map((c) => (
                    <li key={c.email} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <span className="text-ink">{c.name}</span>
                      <span className="font-mono text-[13px] text-muted-foreground">{c.email}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {done.skipped.length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="font-semibold text-ink">{done.skipped.length} dilewati</h3>
                <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
                  {done.skipped.map((s, i) => (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <span className="text-ink">{s.name}</span>
                      <span className="text-[13px] text-muted-foreground">{s.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <DialogFooter>
              <DialogClose render={<Button type="button" />}>Selesai</DialogClose>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
