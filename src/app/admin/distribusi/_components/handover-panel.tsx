"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2, Loader2, Send, Trash2, X } from "lucide-react"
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
import { SelectField } from "@/components/form/select-field"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { formatNumber } from "@/lib/format"
import { snField } from "@/lib/validations/po"
import { HANDOVER_MAX } from "@/lib/validations/distribution"
import { checkHandoverSn, handoverDevices } from "../actions"
import { usePanelActive } from "./panel-active"

export type SalesOption = { value: string; label: string; name: string; held: number }

type Item = { sn: string; error?: string }

export function HandoverPanel({ sales }: { sales: SalesOption[] }) {
  const router = useRouter()
  const active = usePanelActive()
  const [salesId, setSalesId] = React.useState("")
  const [items, setItems] = React.useState<Item[]>([])
  const [checking, setChecking] = React.useState(false)
  const [scanError, setScanError] = React.useState<string>()
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [saving, startSaving] = React.useTransition()
  const [last, setLast] = React.useState<{ count: number; name: string }>()
  const flashKey = React.useRef(0)

  const selected = sales.find((s) => s.value === salesId)
  const hasError = items.some((i) => i.error)
  const full = items.length >= HANDOVER_MAX

  function fail(message: string) {
    feedbackError()
    setFlash({ key: ++flashKey.current, ok: false })
    setScanError(message)
  }

  async function onScan(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    if (items.some((i) => i.sn === parsed.data)) return fail(`SN ${parsed.data} sudah ada di daftar.`)
    if (full) return fail(`Daftar sudah ${HANDOVER_MAX} SN. Simpan dulu, lalu lanjutkan scan.`)

    setChecking(true)
    setScanError(undefined)
    const r = await checkHandoverSn({ code: parsed.data })
    setChecking(false)
    if (!r.ok || !r.data) return fail(r.message ?? "SN gagal dicek. Coba lagi.")

    const sn = r.data.sn
    // Kode berupa IMEI: SN hasil pencarian bisa sudah ada di daftar
    if (items.some((i) => i.sn === sn)) return fail(`SN ${sn} sudah ada di daftar.`)
    feedbackSuccess()
    setFlash({ key: ++flashKey.current, ok: true })
    setLast(undefined)
    setItems((prev) => [{ sn }, ...prev])
  }

  function remove(sn: string) {
    setItems((prev) => prev.filter((i) => i.sn !== sn))
  }

  function submit() {
    if (!selected) return
    startSaving(async () => {
      const r = await handoverDevices({ sales_id: selected.value, sns: items.map((i) => i.sn) })
      setConfirmOpen(false)
      if (r.ok && r.data) {
        toast.success(`${formatNumber(r.data.count)} modem diserahkan ke ${selected.name}.`)
        setLast({ count: r.data.count, name: selected.name })
        setItems([])
        setScanError(undefined)
        router.refresh()
        return
      }
      const message = r.ok ? "Serah terima gagal." : (r.fieldErrors?.sns?.[0] ?? r.fieldErrors?.sales_id?.[0] ?? r.message ?? "Serah terima gagal.")
      toast.error(message)
      // Tandai SN yang ditolak database dan pindahkan ke atas supaya mudah dihapus
      const badSn = /^SN (\S+)/.exec(message)?.[1]
      if (badSn) {
        setItems((prev) => {
          const bad = prev.find((i) => i.sn === badSn)
          if (!bad) return prev
          return [{ ...bad, error: message.split(". Hapus")[0] + "." }, ...prev.filter((i) => i.sn !== badSn)]
        })
      }
    })
  }

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4 md:gap-6">
        <section aria-label="Scan modem" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6">
          <div className="flex flex-col gap-2">
            <Label htmlFor="handover-sales" className="text-[13px] font-medium text-muted-foreground">
              Sales penerima
            </Label>
            {sales.length === 0 ? (
              <p className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
                Belum ada sales aktif. Tambahkan dulu di menu Sales.
              </p>
            ) : (
              <SelectField
                id="handover-sales"
                name="sales_id"
                options={sales.map((s) => ({ value: s.value, label: `${s.label} (pegang ${formatNumber(s.held)})` }))}
                value={salesId}
                onValueChange={setSalesId}
                disabled={saving}
                placeholder="Pilih sales"
              />
            )}
          </div>

          <SnScanner
            label="SN modem"
            hint="Scan barcode SN atau IMEI, atau ketik lalu tekan Enter. Hanya modem berstatus Gudang yang bisa masuk daftar."
            placeholder="Contoh: 323961966677"
            submitLabel="Tambah"
            onSubmit={onScan}
            disabled={!active}
            busy={checking || saving}
            flash={flash}
            error={scanError}
          />
        </section>

        <section aria-label="Daftar SN" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Daftar SN</h2>
            <Badge variant={items.length ? "tint" : "neutral"}>{formatNumber(items.length)} modem</Badge>
          </div>
          {items.length === 0 ? (
            <p className="text-muted-foreground">
              Belum ada SN. Modem yang lolos cek akan muncul di sini sebelum disimpan.
            </p>
          ) : (
            <ol className="flex max-h-[420px] flex-col divide-y divide-border overflow-y-auto">
              {items.map((it) => (
                <li key={it.sn} className="flex items-center gap-3 py-2">
                  {it.error ? (
                    <AlertCircle aria-label="Ditolak" className="size-5 shrink-0 text-danger-foreground" />
                  ) : (
                    <CheckCircle2 aria-label="Siap diserahkan" className="size-5 shrink-0 text-success-foreground" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-mono text-sm text-ink tabular-nums break-all">{it.sn}</span>
                    {it.error ? <span className="text-[13px] text-danger-foreground">{it.error}</span> : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Hapus SN ${it.sn} dari daftar`}
                    disabled={saving}
                    onClick={() => remove(it.sn)}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4 md:gap-6 lg:sticky lg:top-24">
        <section aria-label="Ringkasan serah terima" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
          <span className="text-[13px] font-medium text-muted-foreground">Akan diserahkan</span>
          <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums md:text-[44px]">
            {formatNumber(items.length)}
            <span className="text-2xl text-muted-foreground"> modem</span>
          </p>
          <p className="text-[13px] text-muted-foreground">
            {selected
              ? `Ke ${selected.name}, yang sekarang memegang ${formatNumber(selected.held)} modem.`
              : "Pilih sales penerima dulu."}
          </p>

          {hasError ? (
            <p className="rounded-xl bg-danger px-3.5 py-2.5 text-sm text-danger-foreground">
              Ada SN yang ditolak. Hapus SN bertanda merah, lalu simpan lagi.
            </p>
          ) : null}

          <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <AlertDialogTrigger
              render={<Button className="w-full" />}
              disabled={!selected || items.length === 0 || hasError || saving}
            >
              <Send /> Simpan serah terima
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Serahkan {formatNumber(items.length)} modem ke {selected?.name}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Status modem jadi Dibawa sales dan pemegangnya {selected?.name}. Pastikan fisik modem sudah
                  diterima sales.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={saving}>Batal</AlertDialogCancel>
                <Button disabled={saving} onClick={submit}>
                  {saving ? <Loader2 className="animate-spin" /> : null}
                  Serahkan
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {items.length > 0 ? (
            <ClearButton count={items.length} disabled={saving} onConfirm={() => setItems([])} />
          ) : null}
        </section>

        {last ? (
          <p role="status" className="flex items-start gap-2 rounded-3xl bg-success p-5 text-success-foreground">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            {formatNumber(last.count)} modem sudah diserahkan ke {last.name}. Scan lagi untuk serah terima
            berikutnya.
          </p>
        ) : null}
      </aside>
    </div>
  )
}

function ClearButton({ count, disabled, onConfirm }: { count: number; disabled?: boolean; onConfirm: () => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" className="w-full" />} disabled={disabled}>
        <Trash2 /> Kosongkan daftar
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Kosongkan {formatNumber(count)} SN?</AlertDialogTitle>
          <AlertDialogDescription>
            Daftar scan dihapus dari layar. Belum ada modem yang diserahkan, jadi status modem tidak berubah.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm()
              setOpen(false)
            }}
          >
            Kosongkan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
