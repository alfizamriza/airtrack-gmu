"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, CheckCircle2, CloudOff, FileClock, Loader2, Send, Trash2, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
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
import { FormMessage } from "@/components/form/field"
import type { Option } from "@/components/form/select-field"
import type { PhotoValue } from "@/components/form/photo-input"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { isNetworkError, uploadFieldPhoto } from "@/lib/photo"
import { putQueuedSale } from "@/lib/offline-sales"
import { customerSchema } from "@/lib/validations/sale"
import { snField } from "@/lib/validations/po"
import { checkSellSn, sellDevice } from "../actions"
import {
  DRAFT_MAX_AGE_MS,
  EMPTY_CUSTOMER,
  clearDraft,
  parseDraft,
  useStoredDraft,
  writeDraft,
  type Customer,
  type Location,
  type WizardStep,
} from "./draft"
import { StepCustomer, type CustomerErrors } from "./step-customer"
import { StepLocation, isLocationReady } from "./step-location"
import { EMPTY_SLOT, StepPhotos, type PhotoSlot } from "./step-photos"

const STEP_TITLE: Record<WizardStep, string> = {
  1: "Scan SN modem",
  2: "Data pelanggan",
  3: "Lokasi rumah",
  4: "Foto",
}

type TimingKey = "scan" | "customer" | "location" | "photos" | "submit"
const TIMING_LABEL: Record<TimingKey, string> = {
  scan: "Scan SN",
  customer: "Data pelanggan",
  location: "Lokasi GPS",
  photos: "Foto + unggah",
  submit: "Kirim ke server",
}
type Timings = Partial<Record<TimingKey, number>>

const FIELD_ID: Record<keyof Customer, string> = {
  customer_name: "c-name",
  customer_phone: "c-phone",
  nik_last4: "c-nik",
  address: "c-address",
  village: "c-village",
  area_id: "c-area",
  plan_id: "c-plan",
  ownership_type: "c-name",
  sale_channel: "c-name",
  agent_name: "c-agent",
}

function mmss(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function StepIndicator({ step }: { step: WizardStep }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5" aria-hidden="true">
        {([1, 2, 3, 4] as const).map((n) => (
          <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-tint")} />
        ))}
      </div>
      <p className="text-[13px] font-medium text-muted-foreground">
        Langkah {step} dari 4 · <span className="text-ink">{STEP_TITLE[step]}</span>
      </p>
    </div>
  )
}

function DiscardButton({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
        <Trash2 /> Buang draf
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Buang draf penjualan ini?</AlertDialogTitle>
          <AlertDialogDescription>
            Data pelanggan dan lokasi yang sudah diisi dihapus dari HP ini. Modem tetap Anda pegang.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Kembali</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm()
              setOpen(false)
            }}
          >
            Buang draf
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function SellWizard({
  userId,
  plans,
  areas,
  maxAccuracy,
}: {
  userId: string
  plans: Option[]
  areas: Option[]
  maxAccuracy: number
}) {
  const [step, setStep] = React.useState<WizardStep>(1)
  const [sn, setSn] = React.useState("")
  const [material, setMaterial] = React.useState<string | null>(null)
  const [customer, setCustomer] = React.useState<Customer>(EMPTY_CUSTOMER)
  const [customerErrors, setCustomerErrors] = React.useState<CustomerErrors>({})
  const [location, setLocation] = React.useState<Location | null>(null)
  const [photos, setPhotos] = React.useState<{ house: PhotoSlot; device: PhotoSlot }>({
    house: EMPTY_SLOT,
    device: EMPTY_SLOT,
  })
  const [scanBusy, setScanBusy] = React.useState(false)
  const [scanError, setScanError] = React.useState<string>()
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [submitError, setSubmitError] = React.useState<string>()
  const [timings, setTimings] = React.useState<Timings>({})
  const [done, setDone] = React.useState<{ sn: string; customer: string; timings: Timings; queued: boolean } | null>(
    null
  )

  const flashKey = React.useRef(0)
  const stepStart = React.useRef(0)
  const uploadToken = React.useRef({ house: 0, device: 0 })

  // Titik awal pengukuran waktu (F-18 s/d F-22, target < 3 menit)
  React.useEffect(() => {
    stepStart.current = performance.now()
  }, [])

  // Simpan draf setiap ada perubahan setelah SN valid (tanpa file foto; hanya path yang sudah terunggah)
  React.useEffect(() => {
    if (!sn || done) return
    writeDraft(userId, {
      v: 1,
      sn,
      material,
      step,
      customer,
      location,
      photoPaths: { house: photos.house.path, device: photos.device.path },
      savedAt: Date.now(),
    })
  }, [userId, sn, material, step, customer, location, photos.house.path, photos.device.path, done])

  const storedDraft = parseDraft(useStoredDraft(userId))
  // Banner hanya saat form masih kosong (bukan saat SN ditolak di tengah pengisian)
  const pristine = customer === EMPTY_CUSTOMER && !location && !photos.house.path && !photos.device.path
  const showDraftBanner = step === 1 && !sn && !done && pristine && !!storedDraft

  function lap(key: TimingKey) {
    const now = performance.now()
    const elapsed = now - stepStart.current
    stepStart.current = now
    setTimings((t) => ({ ...t, [key]: (t[key] ?? 0) + elapsed }))
  }

  function resetAll() {
    setStep(1)
    setSn("")
    setMaterial(null)
    setCustomer(EMPTY_CUSTOMER)
    setCustomerErrors({})
    setLocation(null)
    setPhotos({ house: EMPTY_SLOT, device: EMPTY_SLOT })
    setScanError(undefined)
    setSubmitError(undefined)
    setTimings({})
    setDone(null)
    stepStart.current = performance.now()
  }

  function discardDraft() {
    clearDraft(userId)
    resetAll()
    toast.success("Draf dibuang.")
  }

  function resumeDraft() {
    const d = storedDraft
    if (!d) return
    if (Date.now() - d.savedAt > DRAFT_MAX_AGE_MS) {
      clearDraft(userId)
      toast.error("Draf lebih dari 24 jam dan sudah dihapus. Mulai lagi dari scan SN.")
      return
    }
    setSn(d.sn)
    setMaterial(d.material)
    setCustomer({ ...EMPTY_CUSTOMER, ...d.customer })
    setLocation(d.location)
    setPhotos({
      house: { ...EMPTY_SLOT, path: d.photoPaths.house },
      device: { ...EMPTY_SLOT, path: d.photoPaths.device },
    })
    setStep(d.step)
    stepStart.current = performance.now()
  }

  // Langkah 1 -------------------------------------------------------------
  async function onScan(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) {
      feedbackError()
      setFlash({ key: ++flashKey.current, ok: false })
      return setScanError(parsed.error.issues[0].message)
    }
    setScanBusy(true)
    setScanError(undefined)
    let r: Awaited<ReturnType<typeof checkSellSn>>
    try {
      r = await checkSellSn({ code: parsed.data })
    } catch (e) {
      setScanBusy(false)
      feedbackError()
      setFlash({ key: ++flashKey.current, ok: false })
      return setScanError(
        isNetworkError(e)
          ? "Tidak ada sinyal. Cek SN butuh sinyal; coba lagi saat sinyal ada."
          : "SN gagal dicek. Coba lagi."
      )
    }
    setScanBusy(false)
    if (!r.ok || !r.data) {
      feedbackError()
      setFlash({ key: ++flashKey.current, ok: false })
      return setScanError(r.message ?? "SN gagal dicek.")
    }
    feedbackSuccess()
    setFlash({ key: ++flashKey.current, ok: true })
    setSn(r.data.sn)
    setMaterial(r.data.material)
    lap("scan")
    setStep(2)
  }

  // Langkah 2 -------------------------------------------------------------
  function nextFromCustomer() {
    const parsed = customerSchema.safeParse(customer)
    if (!parsed.success) {
      const errs: CustomerErrors = {}
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof Customer
        errs[k] ??= issue.message
      }
      setCustomerErrors(errs)
      const first = parsed.error.issues[0]?.path[0] as keyof Customer | undefined
      if (first) document.getElementById(FIELD_ID[first])?.focus()
      return
    }
    setCustomerErrors({})
    // Simpan nomor HP yang sudah dinormalkan (08...)
    setCustomer((c) => ({ ...c, customer_phone: parsed.data.customer_phone }))
    lap("customer")
    setStep(3)
  }

  // Langkah 4: unggah langsung setelah foto diambil ---------------------------
  async function upload(which: "house" | "device", file: File) {
    const token = ++uploadToken.current[which]
    setPhotos((p) => ({ ...p, [which]: { ...p[which], uploading: true, error: undefined, path: null } }))
    try {
      const path = await uploadFieldPhoto(file, userId, which === "house" ? "rumah" : "modem")
      if (uploadToken.current[which] !== token) return // foto sudah diganti
      setPhotos((p) => ({ ...p, [which]: { ...p[which], uploading: false, path } }))
    } catch (e) {
      if (uploadToken.current[which] !== token) return
      setPhotos((p) => ({
        ...p,
        [which]: { ...p[which], uploading: false, error: e instanceof Error ? e.message : "Foto gagal diunggah." },
      }))
    }
  }

  function onPick(which: "house" | "device", v: PhotoValue | null) {
    setSubmitError(undefined)
    if (!v) {
      uploadToken.current[which]++
      setPhotos((p) => ({ ...p, [which]: EMPTY_SLOT }))
      return
    }
    setPhotos((p) => ({ ...p, [which]: { preview: v, path: null, uploading: true } }))
    void upload(which, v.file)
  }

  function onRetry(which: "house" | "device") {
    const file = photos[which].preview?.file
    if (file) void upload(which, file)
  }

  // F-23 opsi (a): tidak ada sinyal saat Simpan -> simpan penjualan + foto di HP,
  // dikirim otomatis oleh OfflineSync begitu online.
  async function queueOffline(loc: Location, paths: { house: string | null; device: string | null }, merged: Timings) {
    try {
      await putQueuedSale({
        id: crypto.randomUUID(),
        userId,
        createdAt: Date.now(),
        sn,
        input: {
          sn,
          ...customer,
          lat: loc.lat,
          lng: loc.lng,
          gps_accuracy: loc.accuracy,
          location_manual: loc.manual,
        },
        photos: {
          house: { path: paths.house, blob: paths.house ? null : (photos.house.preview?.file ?? null) },
          device: { path: paths.device, blob: paths.device ? null : (photos.device.preview?.file ?? null) },
        },
        status: "menunggu",
      })
    } catch {
      setSubmitError(
        "Tidak ada sinyal dan HP tidak bisa menyimpan antrean. Data tetap tersimpan sebagai draf; kirim lagi saat ada sinyal."
      )
      return
    }
    clearDraft(userId)
    setDone({ sn, customer: customer.customer_name, timings: merged, queued: true })
    feedbackSuccess()
  }

  async function submit() {
    if (!location) return setStep(3)
    const loc = location
    const slots = ["house", "device"] as const
    if (slots.some((w) => !photos[w].path && !photos[w].preview)) {
      setSubmitError("Ambil kedua foto dulu.")
      return
    }
    const tPhotos = performance.now()
    const photosMs = tPhotos - stepStart.current
    stepStart.current = tPhotos
    setSubmitting(true)
    setSubmitError(undefined)
    const finish = (): Timings => {
      const submitMs = performance.now() - stepStart.current
      stepStart.current = performance.now()
      const merged: Timings = {
        ...timings,
        photos: (timings.photos ?? 0) + photosMs,
        submit: (timings.submit ?? 0) + submitMs,
      }
      setTimings(merged)
      return merged
    }

    // Foto yang belum terunggah (gagal tadi atau diambil saat tanpa sinyal)
    const paths = { house: photos.house.path, device: photos.device.path }
    for (const w of slots) {
      if (paths[w]) continue
      const file = photos[w].preview?.file
      if (!file) continue
      if (!navigator.onLine) continue
      try {
        const path = await uploadFieldPhoto(file, userId, w === "house" ? "rumah" : "modem")
        paths[w] = path
        uploadToken.current[w]++
        setPhotos((p) => ({ ...p, [w]: { ...p[w], uploading: false, error: undefined, path } }))
      } catch (e) {
        if (!isNetworkError(e)) {
          setSubmitting(false)
          finish()
          setSubmitError(e instanceof Error ? e.message : "Foto gagal diunggah.")
          return
        }
      }
    }
    if (!navigator.onLine || !paths.house || !paths.device) {
      setSubmitting(false)
      return queueOffline(loc, paths, finish())
    }

    let r: Awaited<ReturnType<typeof sellDevice>>
    try {
      r = await sellDevice({
        sn,
        ...customer,
        lat: loc.lat,
        lng: loc.lng,
        gps_accuracy: loc.accuracy,
        location_manual: loc.manual,
        photo_house_path: paths.house,
        photo_device_path: paths.device,
      })
    } catch (e) {
      setSubmitting(false)
      const merged = finish()
      if (isNetworkError(e)) return queueOffline(loc, paths, merged)
      feedbackError()
      setSubmitError("Penjualan gagal disimpan. Data dan foto tetap tersimpan, tekan Kirim ulang.")
      return
    }
    setSubmitting(false)
    const merged = finish()
    if (r.ok) {
      clearDraft(userId)
      setDone({ sn, customer: customer.customer_name, timings: merged, queued: false })
      feedbackSuccess()
      return
    }
    feedbackError()
    if (r.step === "sn") {
      setSubmitError(undefined)
      setScanError(r.message)
      setSn("")
      setStep(1)
      return
    }
    if (r.step === "location") {
      setStep(3)
      toast.error(r.message)
      return
    }
    if (r.fieldErrors) {
      const errs: CustomerErrors = {}
      for (const [k, v] of Object.entries(r.fieldErrors)) if (v?.[0]) errs[k as keyof Customer] = v[0]
      if (Object.keys(errs).some((k) => k in EMPTY_CUSTOMER)) {
        setCustomerErrors(errs)
        setStep(2)
        toast.error(r.message)
        return
      }
    }
    setSubmitError(r.message)
  }

  // Selesai -----------------------------------------------------------------
  if (done) {
    const total = Object.values(done.timings).reduce((a, b) => a + (b ?? 0), 0)
    const slowest = (Object.entries(done.timings) as [TimingKey, number][]).sort((a, b) => b[1] - a[1])[0]
    return (
      <div className="flex flex-col gap-4">
        <section className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-6 text-center">
          {done.queued ? (
            <>
              <span className="flex size-14 items-center justify-center rounded-full bg-warning text-warning-foreground">
                <CloudOff className="size-7" />
              </span>
              <h2 className="text-xl font-semibold tracking-tight text-ink">Tersimpan di HP</h2>
              <p className="text-muted-foreground">
                Tidak ada sinyal. Penjualan modem <span className="font-mono text-ink">{done.sn}</span> untuk{" "}
                {done.customer} beserta fotonya disimpan di HP ini dan dikirim otomatis begitu ada sinyal.
              </p>
              <p className="text-[13px] text-muted-foreground">
                Jangan hapus data browser atau keluar dari akun sebelum terkirim. Status kiriman ada di menu Jual.
              </p>
            </>
          ) : (
            <>
              <span className="flex size-14 items-center justify-center rounded-full bg-success text-success-foreground">
                <CheckCircle2 className="size-7" />
              </span>
              <h2 className="text-xl font-semibold tracking-tight text-ink">Penjualan tersimpan</h2>
              <p className="text-muted-foreground">
                Modem <span className="font-mono text-ink">{done.sn}</span> terjual ke {done.customer}. Status menunggu
                cocok dengan laporan MyRepublic.
              </p>
            </>
          )}
        </section>

        <section
          aria-label="Waktu pengisian"
          className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5"
        >
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold text-ink">Waktu pengisian</h3>
            <span
              className={cn(
                "font-mono text-lg font-semibold tabular-nums",
                total > 180000 ? "text-danger-foreground" : "text-success-foreground"
              )}
            >
              {mmss(total)}
            </span>
          </div>
          <dl className="flex flex-col divide-y divide-border text-sm">
            {(Object.keys(TIMING_LABEL) as TimingKey[]).map((k) =>
              done.timings[k] != null ? (
                <div key={k} className="flex justify-between py-1.5">
                  <dt className={cn("text-muted-foreground", slowest?.[0] === k && "font-medium text-ink")}>
                    {TIMING_LABEL[k]}
                    {slowest?.[0] === k ? " (paling lama)" : ""}
                  </dt>
                  <dd className="font-mono tabular-nums text-ink">{mmss(done.timings[k]!)}</dd>
                </div>
              ) : null
            )}
          </dl>
          <p className="text-[13px] text-muted-foreground">Target dari scan sampai tersimpan: di bawah 3:00.</p>
        </section>

        <Button className="h-12 w-full" onClick={resetAll}>
          Jual modem lain
        </Button>
        <Button variant="outline" className="w-full" render={<Link href="/sales/modem" />} nativeButton={false}>
          Lihat modem saya
        </Button>
      </div>
    )
  }

  const busyPhotos = photos.house.uploading || photos.device.uploading
  // Foto tanpa sinyal tetap bisa disimpan: cukup ada file di HP (diunggah saat Simpan atau dari antrean)
  const photosReady =
    (!!photos.house.path || !!photos.house.preview) && (!!photos.device.path || !!photos.device.preview)

  return (
    <div className="flex flex-col gap-5">
      {showDraftBanner && storedDraft ? (
        <section className="flex flex-col gap-3 rounded-3xl border-2 border-primary bg-tint p-4">
          <div className="flex items-start gap-3">
            <FileClock className="mt-0.5 size-5 shrink-0 text-primary-strong" aria-hidden="true" />
            <p className="text-sm text-ink">
              Ada draf penjualan modem <span className="font-mono font-medium">{storedDraft.sn}</span>
              {storedDraft.customer.customer_name ? ` untuk ${storedDraft.customer.customer_name}` : ""} yang belum
              dikirim.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={discardDraft}>
              <Trash2 /> Buang
            </Button>
            <Button className="flex-1" onClick={resumeDraft}>
              <Undo2 /> Lanjutkan
            </Button>
          </div>
        </section>
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <StepIndicator step={step} />
        </div>
        {sn ? <DiscardButton onConfirm={discardDraft} /> : null}
      </div>

      {sn && step > 1 ? (
        <p className="rounded-2xl bg-tint px-4 py-2.5 text-sm text-primary-strong">
          Modem <span className="font-mono font-medium tabular-nums">{sn}</span>
          {material ? ` · ${material}` : ""}
        </p>
      ) : null}

      {step === 1 ? (
        <SnScanner
          label="SN modem yang dijual"
          hint="Scan barcode SN di modem. Hanya modem yang sedang Anda pegang yang bisa dijual."
          placeholder="Contoh: 323961966677"
          submitLabel="Lanjut"
          onSubmit={onScan}
          busy={scanBusy}
          flash={flash}
          error={scanError}
          autoFocus={false}
        />
      ) : step === 2 ? (
        <StepCustomer value={customer} onChange={setCustomer} errors={customerErrors} plans={plans} areas={areas} />
      ) : step === 3 ? (
        <StepLocation value={location} onChange={setLocation} maxAccuracy={maxAccuracy} />
      ) : (
        <StepPhotos
          house={photos.house}
          device={photos.device}
          onPick={onPick}
          onRetry={onRetry}
          disabled={submitting}
        />
      )}

      {step === 4 ? <FormMessage message={submitError} /> : null}

      {step > 1 ? (
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-12"
            disabled={submitting}
            onClick={() => setStep((s) => (s - 1) as WizardStep)}
          >
            <ArrowLeft /> Kembali
          </Button>
          {step === 2 ? (
            <Button className="h-12 flex-1" onClick={nextFromCustomer}>
              Lanjut <ArrowRight />
            </Button>
          ) : step === 3 ? (
            <Button
              className="h-12 flex-1"
              disabled={!isLocationReady(location, maxAccuracy)}
              onClick={() => {
                lap("location")
                setStep(4)
              }}
            >
              Pakai lokasi ini <ArrowRight />
            </Button>
          ) : (
            <Button className="h-12 flex-1" disabled={!photosReady || busyPhotos || submitting} onClick={submit}>
              {submitting || busyPhotos ? <Loader2 className="animate-spin" /> : <Send />}
              {submitting
                ? "Mengirim…"
                : busyPhotos
                  ? "Mengunggah foto…"
                  : submitError
                    ? "Kirim ulang"
                    : "Simpan penjualan"}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
