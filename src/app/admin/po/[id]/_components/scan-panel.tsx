"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Lock, Loader2, Undo2, XCircle } from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { SelectField, type Option } from "@/components/form/select-field"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { formatNumber } from "@/lib/format"
import { imeiField, snField } from "@/lib/validations/po"
import { closeBatch, receiveDevice } from "../../actions"
import { DiffBadge } from "../../_components/batch-status"
import { ImportExcel } from "./import-excel"

type SessionItem = {
  key: number
  sn: string
  imei: string | null
  ok: boolean
  message?: string
  at: string
}

type Batch = { id: number; poNumber: string; expected: number; isOpen: boolean }

function timeNow() {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date())
}

function Progress({ scanned, expected }: { scanned: number; expected: number }) {
  const pct = expected > 0 ? Math.min(100, Math.round((scanned / expected) * 100)) : 0
  return (
    <section aria-label="Progres batch" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-muted-foreground">Sudah discan</span>
        <DiffBadge expected={expected} scanned={scanned} />
      </div>
      <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums md:text-[44px]">
        {formatNumber(scanned)}
        <span className="text-2xl text-muted-foreground"> / {formatNumber(expected)}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={expected}
        aria-valuenow={scanned}
        aria-label="Progres scan"
        className="h-2.5 overflow-hidden rounded-full bg-tint"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            scanned > expected ? "bg-danger-foreground" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[13px] text-muted-foreground">
        {scanned === expected
          ? "Jumlah sudah cocok dengan PO."
          : scanned < expected
            ? `Kurang ${formatNumber(expected - scanned)} modem.`
            : `Lebih ${formatNumber(scanned - expected)} modem dari jumlah PO. Periksa lagi fisiknya.`}
      </p>
    </section>
  )
}

function CloseBatchButton({ batch, scanned }: { batch: Batch; scanned: number }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [open, setOpen] = React.useState(false)
  const mismatch = scanned !== batch.expected

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" className="w-full" />}>
        <Lock /> Tutup batch
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tutup batch PO {batch.poNumber}?</AlertDialogTitle>
          <AlertDialogDescription>
            Setelah ditutup, modem tidak bisa ditambahkan lagi ke batch ini.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mismatch ? (
          <p className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
            Jumlah belum cocok: {formatNumber(scanned)} discan dari {formatNumber(batch.expected)} yang
            diharapkan ({scanned < batch.expected ? "kurang" : "lebih"}{" "}
            {formatNumber(Math.abs(batch.expected - scanned))}). Tutup hanya kalau selisih ini sudah
            dicek.
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <Button
            variant={mismatch ? "destructive" : "default"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await closeBatch({ id: batch.id })
                if (r.ok) {
                  toast.success(r.message)
                  setOpen(false)
                  router.refresh()
                } else {
                  toast.error(r.message)
                }
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {mismatch ? "Tetap tutup" : "Tutup batch"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function ScanPanel({
  batch,
  initialScanned,
  materials,
}: {
  batch: Batch
  initialScanned: number
  materials: Option[]
}) {
  const router = useRouter()
  const [materialId, setMaterialId] = React.useState(materials[0]?.value ?? "")
  const [withImei, setWithImei] = React.useState(true)
  const [step, setStep] = React.useState<"sn" | "imei">("sn")
  const [pendingSn, setPendingSn] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const [items, setItems] = React.useState<SessionItem[]>([])
  const [scanned, setScanned] = React.useState(initialScanned)
  const keyRef = React.useRef(0)

  // Sinkron dengan server setelah refresh (contoh: setelah impor Excel)
  const [lastInitial, setLastInitial] = React.useState(initialScanned)
  if (initialScanned !== lastInitial) {
    setLastInitial(initialScanned)
    setScanned(initialScanned)
  }

  const disabled = !batch.isOpen || !materialId

  function fail(message: string, sn?: string, imei?: string | null) {
    feedbackError()
    setFlash({ key: ++keyRef.current, ok: false })
    setError(message)
    if (sn) {
      setItems((prev) =>
        [{ key: keyRef.current, sn, imei: imei ?? null, ok: false, message, at: timeNow() }, ...prev].slice(0, 200)
      )
    }
  }

  async function save(sn: string, imei: string) {
    setBusy(true)
    setError(undefined)
    const r = await receiveDevice({ batch_id: batch.id, material_id: materialId, sn, imei })
    setBusy(false)
    if (r.ok && r.data) {
      feedbackSuccess()
      setFlash({ key: ++keyRef.current, ok: true })
      setScanned((n) => n + 1)
      setItems((prev) =>
        [{ key: keyRef.current, sn: r.data!.sn, imei: r.data!.imei, ok: true, at: timeNow() }, ...prev].slice(0, 200)
      )
      setStep("sn")
      setPendingSn("")
      return
    }
    const message = r.ok ? "Modem gagal disimpan." : (r.fieldErrors?.imei?.[0] ?? r.fieldErrors?.sn?.[0] ?? r.message ?? "Modem gagal disimpan.")
    fail(message, sn, imei || null)
    // Masalah di IMEI: tetap di langkah IMEI untuk SN yang sama
    if (/IMEI/i.test(message) && !/SN /.test(message)) {
      setStep("imei")
    } else {
      setStep("sn")
      setPendingSn("")
    }
  }

  function onSn(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    setError(undefined)
    if (withImei) {
      setPendingSn(parsed.data)
      setStep("imei")
    } else {
      void save(parsed.data, "")
    }
  }

  function onImei(code: string) {
    const parsed = imeiField.safeParse(code)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    if (parsed.data && parsed.data === pendingSn) {
      return fail("IMEI sama dengan SN. Scan barcode IMEI, bukan SN.")
    }
    void save(pendingSn, parsed.data)
  }

  const okCount = items.filter((i) => i.ok).length
  const failCount = items.length - okCount

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4 md:gap-6">
        <section aria-label="Scan modem" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6">
          {!batch.isOpen ? (
            <p className="flex items-center gap-2 rounded-xl bg-neutral px-3.5 py-2.5 text-sm text-neutral-foreground">
              <Lock className="size-4" /> Batch sudah ditutup. Modem tidak bisa ditambah lagi.
            </p>
          ) : materials.length === 0 ? (
            <p className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
              Belum ada material. Tambahkan dulu di menu Master, tab Material.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="flex flex-col gap-2">
              <Label htmlFor="scan-material" className="text-[13px] font-medium text-muted-foreground">
                Material
              </Label>
              <SelectFieldControlled
                id="scan-material"
                options={materials}
                value={materialId}
                onChange={setMaterialId}
                disabled={!batch.isOpen || busy}
              />
            </div>
            <label className="flex h-11 cursor-pointer items-center gap-3 rounded-full border border-border px-4 text-sm font-medium text-ink has-focus-visible:ring-2 has-focus-visible:ring-primary/30">
              <input
                type="checkbox"
                checked={withImei}
                onChange={(e) => {
                  setWithImei(e.target.checked)
                  setStep("sn")
                  setPendingSn("")
                }}
                className="size-5 accent-primary-strong"
              />
              Isi IMEI juga
            </label>
          </div>

          {step === "imei" ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-tint px-4 py-3">
              <span className="min-w-0 text-sm text-primary-strong">
                SN <span className="font-mono font-medium tabular-nums">{pendingSn}</span>. Sekarang scan
                IMEI, atau tekan Enter kalau tanpa IMEI.
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStep("sn")
                  setPendingSn("")
                  setError(undefined)
                }}
              >
                <Undo2 /> Ulang
              </Button>
            </div>
          ) : null}

          <SnScanner
            label={step === "sn" ? "SN modem" : "IMEI (opsional)"}
            hint={
              step === "sn"
                ? "Scan barcode SN, atau ketik lalu tekan Enter. Scanner USB langsung bisa dipakai."
                : "15 digit. Kosongkan lalu Enter untuk menyimpan tanpa IMEI."
            }
            placeholder={step === "sn" ? "Contoh: 323961966677" : "15 digit IMEI"}
            inputMode={step === "imei" ? "numeric" : "text"}
            onSubmit={step === "sn" ? onSn : onImei}
            allowEmpty={step === "imei"}
            submitLabel={step === "sn" ? (withImei ? "Lanjut" : "Simpan") : "Simpan"}
            disabled={disabled}
            busy={busy}
            flash={flash}
            error={error}
          />
        </section>

        <section aria-label="Hasil scan sesi ini" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Scan sesi ini</h2>
            <span className="flex gap-1">
              <Badge variant="success">{okCount} masuk</Badge>
              {failCount ? <Badge variant="danger">{failCount} gagal</Badge> : null}
            </span>
          </div>
          {items.length === 0 ? (
            <p className="text-muted-foreground">Belum ada scan. SN yang berhasil masuk akan muncul di sini.</p>
          ) : (
            <ol className="flex max-h-[420px] flex-col divide-y divide-border overflow-y-auto">
              {items.map((it) => (
                <li key={it.key} className="flex items-start gap-3 py-2.5">
                  {it.ok ? (
                    <CheckCircle2 aria-label="Berhasil" className="mt-0.5 size-5 shrink-0 text-success-foreground" />
                  ) : (
                    <XCircle aria-label="Gagal" className="mt-0.5 size-5 shrink-0 text-danger-foreground" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-mono text-sm text-ink tabular-nums break-all">
                      {it.sn}
                      {it.imei ? <span className="text-muted-foreground"> · IMEI {it.imei}</span> : null}
                    </span>
                    {it.message ? <span className="text-[13px] text-danger-foreground">{it.message}</span> : null}
                  </div>
                  <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{it.at}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4 md:gap-6 lg:sticky lg:top-24">
        <Progress scanned={scanned} expected={batch.expected} />
        {batch.isOpen ? (
          <>
            <ImportExcel
              batchId={batch.id}
              materialId={materialId}
              disabled={disabled}
              onDone={() => router.refresh()}
            />
            <CloseBatchButton batch={batch} scanned={scanned} />
          </>
        ) : null}
      </aside>
    </div>
  )
}

// Select terkontrol untuk material (nilai dipakai langsung, tidak lewat FormData)
function SelectFieldControlled({
  id,
  options,
  value,
  onChange,
  disabled,
}: {
  id: string
  options: Option[]
  value: string
  onChange: (v: string) => void
  disabled?: boolean
}) {
  return (
    <SelectField
      id={id}
      name="material_id"
      options={options}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder="Pilih material"
    />
  )
}
