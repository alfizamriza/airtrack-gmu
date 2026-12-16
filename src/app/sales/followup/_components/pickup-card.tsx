"use client"

import * as React from "react"
import { CircleX, Loader2, MapPin, PackageCheck, Phone } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { SnScanner } from "@/components/sn-scanner"
import { useServerForm } from "@/hooks/use-server-form"
import { normalizeSn } from "@/lib/imei"
import { confirmPickupSchema, failPickupSchema } from "@/lib/validations/pickup"
import { confirmPickup, failPickup } from "../actions"

export type PickupTask = {
  id: number
  customerName: string
  address: string
  phone: string | null
  telHref: string | null
  mapHref: string | null
  sn: string
  reason: string
  note: string | null
  scheduledLabel: string | null // DD/MM/YYYY
  overdue: boolean
  isToday: boolean
}

type Errors = Partial<Record<"sn" | "form", string>>

// Lokasi opsional: penarikan tetap tersimpan walau GPS ditolak atau lambat
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    )
  })
}

function ConfirmDialog({
  task,
  open,
  onOpenChange,
}: {
  task: PickupTask
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const [scanned, setScanned] = React.useState("")
  const [typed, setTyped] = React.useState("")
  const [errors, setErrors] = React.useState<Errors>({})
  const [pending, startTransition] = React.useTransition()

  function close(o: boolean) {
    if (pending) return
    onOpenChange(o)
  }

  function onScan(code: string) {
    const v = normalizeSn(code)
    setScanned(v)
    setErrors((e) => ({
      ...e,
      sn: v === task.sn ? undefined : `SN ${v} berbeda dengan SN pelanggan (${task.sn}). Periksa modemnya.`,
    }))
  }

  // Bukan <form>: SnScanner sudah punya form sendiri dan form tidak boleh bersarang
  function submit() {
    // SN diketik tapi tombol Pakai belum ditekan: isian ketikan yang dipakai
    const sn = normalizeSn(typed) || scanned
    if (sn && sn !== scanned) setScanned(sn)
    const check = confirmPickupSchema.safeParse({ id: task.id, sn })
    if (!check.success) {
      const next: Errors = {}
      for (const i of check.error.issues) next[String(i.path[0]) as keyof Errors] ??= i.message
      if (!sn) next.sn = "Scan SN modem yang ditarik."
      setErrors(next)
      return
    }
    if (sn !== task.sn) {
      setErrors({ sn: `SN ${sn} berbeda dengan SN pelanggan (${task.sn}). Periksa modemnya.` })
      return
    }
    setErrors({})

    startTransition(async () => {
      const pos = await currentPosition()
      const r = await confirmPickup({ id: task.id, sn, lat: pos?.lat, lng: pos?.lng })
      if (r.ok) {
        toast.success(r.message)
        onOpenChange(false)
        return
      }
      setErrors({ sn: r.fieldErrors?.sn?.[0], form: r.message })
    })
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Konfirmasi modem ditarik</DialogTitle>
          <DialogDescription>
            {task.customerName} · SN <span className="font-mono">{task.sn}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <SnScanner
              label="Scan SN modem yang ditarik"
              placeholder={`Contoh: ${task.sn}`}
              submitLabel="Pakai"
              onSubmit={onScan}
              onValueChange={setTyped}
              disabled={pending}
              error={errors.sn}
              autoFocus={false}
            />
            {scanned && !errors.sn ? (
              <p className="text-[13px] text-success-foreground">
                SN <span className="font-mono">{scanned}</span> cocok.
              </p>
            ) : null}
          </div>
          <p className="text-[13px] text-muted-foreground">
            Lokasi GPS ikut dicatat kalau izin lokasi diberikan. Modem lalu tercatat dibawa Anda sampai dicek di gudang.
          </p>
          <FormMessage message={errors.form} />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => close(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FailDialog({
  task,
  open,
  onOpenChange,
}: {
  task: PickupTask
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const options = React.useMemo(() => ({ onSuccess: () => onOpenChange(false) }), [onOpenChange])
  const { submit, errors, message, pending, reset } = useServerForm(failPickupSchema, failPickup, options)
  const fid = `pf-${task.id}`

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Penarikan gagal</DialogTitle>
          <DialogDescription>{task.customerName}</DialogDescription>
        </DialogHeader>
        <form
          id={fid}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit({ id: task.id, reason: String(new FormData(e.currentTarget).get("reason") ?? "") })
          }}
          className="flex flex-col gap-5"
        >
          <Field
            id={`${fid}-reason`}
            label="Alasan"
            hint="Contoh: rumah kosong, pelanggan menolak, modem hilang."
            error={errors?.reason?.[0]}
          >
            <Textarea id={`${fid}-reason`} name="reason" rows={3} maxLength={300} aria-invalid={!!errors?.reason} />
          </Field>
          <FormMessage message={message} />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" form={fid} variant="destructive" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// F-52, F-53: satu tugas penarikan untuk petugas
export function PickupCard({ task }: { task: PickupTask }) {
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [failOpen, setFailOpen] = React.useState(false)

  return (
    <li className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-primary-strong">Tarik modem</span>
        {task.scheduledLabel ? (
          <Badge variant={task.overdue ? "danger" : task.isToday ? "warning" : "neutral"} className="tabular-nums">
            {task.overdue ? `Lewat ${task.scheduledLabel}` : task.scheduledLabel}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-lg font-semibold tracking-tight text-ink">{task.customerName}</span>
        <span className="text-sm text-muted-foreground">{task.address}</span>
        <span className="text-[13px] text-muted-foreground">
          SN <span className="font-mono tabular-nums">{task.sn}</span>
          {task.phone ? (
            <>
              {" · "}
              <span className="font-mono tabular-nums">{task.phone}</span>
            </>
          ) : null}
        </span>
      </div>
      <p className="text-sm text-ink">{task.reason}</p>
      {task.note ? <p className="text-[13px] text-muted-foreground">Catatan admin: {task.note}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {task.telHref ? (
          <Button variant="outline" size="lg" render={<a href={task.telHref} />} nativeButton={false}>
            <Phone /> Telepon
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            <Phone /> Telepon
          </Button>
        )}
        {task.mapHref ? (
          <Button
            variant="outline"
            size="lg"
            render={<a href={task.mapHref} target="_blank" rel="noopener noreferrer" />}
            nativeButton={false}
          >
            <MapPin /> Peta
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            <MapPin /> Tanpa lokasi
          </Button>
        )}
      </div>
      <Button size="lg" onClick={() => setConfirmOpen(true)}>
        <PackageCheck /> Modem sudah ditarik
      </Button>
      <Button variant="ghost" onClick={() => setFailOpen(true)}>
        <CircleX /> Tidak berhasil ditarik
      </Button>
      <ConfirmDialog task={task} open={confirmOpen} onOpenChange={setConfirmOpen} />
      <FailDialog task={task} open={failOpen} onOpenChange={setFailOpen} />
    </li>
  )
}
