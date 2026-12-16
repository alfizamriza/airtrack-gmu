"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Building2, CheckCircle2, ImageIcon, Loader2, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Field, FormMessage } from "@/components/form/field"
import { PhotoInput, type PhotoValue } from "@/components/form/photo-input"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { formatNumber, todayWib } from "@/lib/format"
import { uploadFieldPhoto } from "@/lib/photo"
import { snField } from "@/lib/validations/po"
import { MORA_RETURN_MAX } from "@/lib/validations/distribution"
import { checkMoraSn, returnToMora } from "../actions"
import { usePanelActive } from "./panel-active"

// Riwayat serah terima ke Mora, sudah diratakan di server
export type MoraReturnRow = {
  id: number
  returnedOn: string // DD/MM/YYYY
  receiver: string
  count: number
  note: string | null
  by: string
  photoUrl?: string
}

type Item = { sn: string; status: string; customer: string | null; error?: string }
type Errors = Partial<Record<"returned_on" | "receiver" | "note" | "photo", string>>

// Modem Retur pelanggan / Rusak diserahkan ke kantor MyRepublic (Mora) Banda Aceh. Status akhir.
export function MoraPanel({ userId, history }: { userId: string; history: MoraReturnRow[] }) {
  const router = useRouter()
  const active = usePanelActive()
  const [items, setItems] = React.useState<Item[]>([])
  const [checking, setChecking] = React.useState(false)
  const [scanError, setScanError] = React.useState<string>()
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const flashKey = React.useRef(0)

  const [today, setToday] = React.useState("")
  const [returnedOn, setReturnedOn] = React.useState("")
  const [receiver, setReceiver] = React.useState("")
  const [note, setNote] = React.useState("")
  const [photo, setPhoto] = React.useState<PhotoValue | null>(null)
  const [uploaded, setUploaded] = React.useState<string | null>(null)
  const [errors, setErrors] = React.useState<Errors>({})
  const [message, setMessage] = React.useState<string>()
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [saving, startSaving] = React.useTransition()

  // Tanggal hari ini dibaca di browser setelah tampil (bukan saat render server)
  React.useEffect(() => {
    const t = todayWib()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sengaja: jam dibaca di browser, bukan saat render server
    setToday(t)
    setReturnedOn((v) => v || t)
  }, [])

  const hasError = items.some((i) => i.error)
  const full = items.length >= MORA_RETURN_MAX

  function fail(msg: string) {
    feedbackError()
    setFlash({ key: ++flashKey.current, ok: false })
    setScanError(msg)
  }

  async function onScan(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    if (items.some((i) => i.sn === parsed.data)) return fail(`SN ${parsed.data} sudah ada di daftar.`)
    if (full) return fail(`Daftar sudah ${MORA_RETURN_MAX} SN. Simpan dulu, lalu lanjutkan scan.`)

    setChecking(true)
    setScanError(undefined)
    const r = await checkMoraSn({ code: parsed.data })
    setChecking(false)
    if (!r.ok || !r.data) return fail(r.message ?? "SN gagal dicek. Coba lagi.")
    const found = r.data
    if (items.some((i) => i.sn === found.sn)) return fail(`SN ${found.sn} sudah ada di daftar.`)
    feedbackSuccess()
    setFlash({ key: ++flashKey.current, ok: true })
    setItems((prev) => [found, ...prev])
  }

  function openConfirm() {
    const next: Errors = {}
    if (!returnedOn) next.returned_on = "Pilih tanggal pengembalian."
    else if (today && returnedOn > today) next.returned_on = "Tanggal tidak boleh di masa depan."
    if (receiver.trim().length < 2) next.receiver = "Tulis nama penerima di kantor Mora."
    setErrors(next)
    setMessage(undefined)
    if (next.returned_on || next.receiver) return
    setConfirmOpen(true)
  }

  function submit() {
    startSaving(async () => {
      // Foto diunggah sekali; kalau simpan gagal, path yang sama dipakai lagi
      let path = uploaded ?? ""
      if (photo && !uploaded) {
        try {
          path = await uploadFieldPhoto(photo.file, userId, "mora")
          setUploaded(path)
        } catch (e) {
          setConfirmOpen(false)
          setMessage(e instanceof Error ? e.message : "Foto gagal diunggah.")
          return
        }
      }
      const r = await returnToMora({
        sns: items.map((i) => i.sn),
        returned_on: returnedOn,
        receiver,
        note,
        photo_path: path,
      })
      setConfirmOpen(false)
      if (r.ok) {
        toast.success(`${formatNumber(r.data?.count ?? items.length)} modem dicatat dikembalikan ke Mora.`)
        setItems([])
        setNote("")
        setPhoto(null)
        setUploaded(null)
        setErrors({})
        setScanError(undefined)
        router.refresh()
        return
      }
      setErrors({
        returned_on: r.fieldErrors?.returned_on?.[0],
        receiver: r.fieldErrors?.receiver?.[0],
        note: r.fieldErrors?.note?.[0],
        photo: r.fieldErrors?.photo_path?.[0],
      })
      const msg = r.fieldErrors?.sns?.[0] ?? r.message
      setMessage(msg)
      // Tandai SN yang ditolak database dan pindahkan ke atas supaya mudah dihapus
      const badSn = msg ? /^SN (\S+)/.exec(msg)?.[1] : undefined
      if (badSn && msg) {
        setItems((prev) => {
          const bad = prev.find((i) => i.sn === badSn)
          if (!bad) return prev
          return [{ ...bad, error: msg.split(". Hapus")[0] + "." }, ...prev.filter((i) => i.sn !== badSn)]
        })
      }
    })
  }

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4 md:gap-6">
        <section
          aria-label="Scan modem"
          className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <SnScanner
            label="SN modem"
            hint="Scan barcode SN atau IMEI, atau ketik lalu tekan Enter. Hanya modem Retur pelanggan atau Rusak yang bisa masuk daftar."
            placeholder="Contoh: 323961966677"
            submitLabel="Tambah"
            onSubmit={onScan}
            disabled={!active}
            busy={checking || saving}
            flash={flash}
            error={scanError}
          />
        </section>

        <section
          aria-label="Daftar SN"
          className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Daftar SN</h2>
            <Badge variant={items.length ? "tint" : "neutral"}>{formatNumber(items.length)} modem</Badge>
          </div>
          {items.length === 0 ? (
            <p className="text-muted-foreground">Belum ada SN. Modem yang lolos cek akan muncul di sini.</p>
          ) : (
            <ol className="flex max-h-[420px] flex-col divide-y divide-border overflow-y-auto">
              {items.map((it) => (
                <li key={it.sn} className="flex items-center gap-3 py-2">
                  {it.error ? (
                    <AlertCircle aria-label="Ditolak" className="size-5 shrink-0 text-danger-foreground" />
                  ) : (
                    <CheckCircle2 aria-label="Siap dikembalikan" className="size-5 shrink-0 text-success-foreground" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-mono text-sm break-all text-ink tabular-nums">{it.sn}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {it.status}
                      {it.customer ? ` · ${it.customer}` : ""}
                    </span>
                    {it.error ? <span className="text-[13px] text-danger-foreground">{it.error}</span> : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Hapus SN ${it.sn} dari daftar`}
                    disabled={saving}
                    onClick={() => setItems((prev) => prev.filter((i) => i.sn !== it.sn))}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section
          aria-label="Riwayat pengembalian ke Mora"
          className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <h2 className="text-lg font-semibold tracking-tight text-ink">Riwayat pengembalian</h2>
          {history.length === 0 ? (
            <p className="text-muted-foreground">Belum ada modem yang dikembalikan ke Mora.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3 text-sm">
                  <span className="w-24 shrink-0 text-ink tabular-nums">{h.returnedOn}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-medium text-ink">
                      {formatNumber(h.count)} modem · diterima {h.receiver}
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      Dicatat {h.by}
                      {h.note ? ` · ${h.note}` : ""}
                    </span>
                  </div>
                  {h.photoUrl ? (
                    <a
                      href={h.photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 rounded-full text-[13px] font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      <ImageIcon className="size-4" /> Tanda terima
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4 md:gap-6 lg:sticky lg:top-24">
        <section
          aria-label="Data serah terima"
          className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <span className="text-[13px] font-medium text-muted-foreground">Akan dikembalikan ke Mora</span>
          <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums md:text-[44px]">
            {formatNumber(items.length)}
            <span className="text-2xl text-muted-foreground"> modem</span>
          </p>

          <Field id="mora-date" label="Tanggal diserahkan" error={errors.returned_on}>
            <Input
              id="mora-date"
              type="date"
              value={returnedOn}
              max={today || undefined}
              onChange={(e) => setReturnedOn(e.target.value)}
              className="tabular-nums"
              aria-invalid={!!errors.returned_on}
              disabled={saving}
            />
          </Field>
          <Field id="mora-receiver" label="Nama penerima di kantor Mora" error={errors.receiver}>
            <Input
              id="mora-receiver"
              value={receiver}
              maxLength={100}
              onChange={(e) => setReceiver(e.target.value)}
              aria-invalid={!!errors.receiver}
              disabled={saving}
            />
          </Field>
          <Field id="mora-note" label="Catatan (opsional)" error={errors.note}>
            <Textarea
              id="mora-note"
              value={note}
              rows={2}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={!!errors.note}
              disabled={saving}
            />
          </Field>
          <PhotoInput
            id="mora-photo"
            label="Foto tanda terima (opsional)"
            value={photo}
            onChange={(v) => {
              setPhoto(v)
              setUploaded(null)
            }}
            error={errors.photo}
            disabled={saving}
          />

          {hasError ? (
            <p className="rounded-xl bg-danger px-3.5 py-2.5 text-sm text-danger-foreground">
              Ada SN yang ditolak. Hapus SN bertanda merah, lalu simpan lagi.
            </p>
          ) : null}
          <FormMessage message={message} />

          <Button className="w-full" disabled={items.length === 0 || hasError || saving} onClick={openConfirm}>
            <Building2 /> Simpan pengembalian
          </Button>

          <AlertDialog open={confirmOpen} onOpenChange={(o) => !saving && setConfirmOpen(o)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Kembalikan {formatNumber(items.length)} modem ke Mora?</AlertDialogTitle>
                <AlertDialogDescription>
                  Status modem jadi Dikembalikan ke Mora dan keluar dari stok GMU. Pelanggan yang masih tercatat di
                  modem ini ditutup, penarikan atau permintaan yang menunggu dibatalkan. Tidak bisa dibatalkan dari
                  aplikasi.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={saving}>Batal</AlertDialogCancel>
                <Button disabled={saving} onClick={submit}>
                  {saving ? <Loader2 className="animate-spin" /> : null}
                  Kembalikan
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </aside>
    </div>
  )
}
