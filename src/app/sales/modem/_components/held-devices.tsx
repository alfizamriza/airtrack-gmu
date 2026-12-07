"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowRightLeft, Clock, Loader2, Router, Search, Undo2 } from "lucide-react"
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField } from "@/components/form/select-field"
import { normalizeCode } from "@/lib/imei"
import { cancelRequest, requestReturn, requestTransfer } from "../actions"
import type { HeldDevice, OutgoingRequest, SalesTarget } from "./types"

function TransferDialog({ device, targets }: { device: HeldDevice; targets: SalesTarget[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [to, setTo] = React.useState("")
  const [note, setNote] = React.useState("")
  const [errors, setErrors] = React.useState<{ to?: string; note?: string }>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function submit() {
    if (!to) return setErrors({ to: "Pilih sales tujuan." })
    setErrors({})
    setMessage(undefined)
    startTransition(async () => {
      const r = await requestTransfer({ sn: device.sn, to_user: to, note })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setTo("")
        setNote("")
        router.refresh()
        return
      }
      setErrors({ to: r.fieldErrors?.to_user?.[0], note: r.fieldErrors?.note?.[0] })
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="flex-1" />} disabled={targets.length === 0}>
        <ArrowRightLeft /> Transfer
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfer {device.sn}</DialogTitle>
          <DialogDescription>
            Modem tetap tercatat milik Anda sampai sales tujuan menekan Terima di HP-nya.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field id={`to-${device.id}`} label="Sales tujuan" error={errors.to}>
            <SelectField
              id={`to-${device.id}`}
              name="to_user"
              options={targets}
              value={to}
              onValueChange={setTo}
              invalid={!!errors.to}
              disabled={pending}
              placeholder="Pilih sales"
            />
          </Field>
          <Field id={`tnote-${device.id}`} label="Catatan (opsional)" error={errors.note}>
            <Textarea
              id={`tnote-${device.id}`}
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              disabled={pending}
              placeholder="Contoh: dititip di toko A"
            />
          </Field>
          <FormMessage message={message} />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Ajukan transfer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReturnDialog({ device }: { device: HeldDevice }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" className="flex-1" />}>
        <Undo2 /> Retur
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ajukan retur {device.sn}?</AlertDialogTitle>
          <AlertDialogDescription>
            Bawa modem ke gudang. Retur selesai setelah admin scan SN-nya, lalu modem tidak lagi tercatat
            milik Anda.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field id={`rnote-${device.id}`} label="Alasan (opsional)">
          <Textarea
            id={`rnote-${device.id}`}
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            disabled={pending}
            placeholder="Contoh: tidak laku di area saya"
          />
        </Field>
        <FormMessage message={message} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setMessage(undefined)
                const r = await requestReturn({ sn: device.sn, note })
                if (r.ok) {
                  toast.success(r.message)
                  setOpen(false)
                  setNote("")
                  router.refresh()
                } else {
                  setMessage(r.fieldErrors?.note?.[0] ?? r.message)
                }
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Ajukan retur
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function CancelRequestButton({ request, sn }: { request: OutgoingRequest; sn: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const what = request.type === "transfer" ? `transfer ke ${request.to}` : "retur"

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="w-full" />}>
        Batalkan {request.type === "transfer" ? "transfer" : "retur"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan {what}?</AlertDialogTitle>
          <AlertDialogDescription>Modem {sn} tetap Anda pegang seperti biasa.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await cancelRequest({ id: request.id })
                setOpen(false)
                if (r.ok) toast.success(r.message)
                else toast.error(r.message)
                router.refresh()
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Batalkan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// F-12: daftar modem yang dipegang + aksi transfer / retur per modem
export function HeldDevices({
  devices,
  outgoing,
  targets,
}: {
  devices: HeldDevice[]
  outgoing: OutgoingRequest[]
  targets: SalesTarget[]
}) {
  const [q, setQ] = React.useState("")
  const byDevice = new Map(outgoing.map((r) => [r.deviceId, r]))
  const needle = normalizeCode(q).toUpperCase()
  const shown = needle
    ? devices.filter((d) => d.sn.toUpperCase().includes(needle) || d.imei?.includes(needle))
    : devices

  if (devices.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-8 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
          <Router className="size-5" />
        </span>
        <p className="font-medium text-ink">Belum ada modem</p>
        <p className="text-sm text-muted-foreground">Modem muncul di sini setelah admin melakukan serah terima.</p>
      </div>
    )
  }

  return (
    <section aria-labelledby="dipegang" className="flex flex-col gap-3">
      <h2 id="dipegang" className="text-lg font-semibold tracking-tight text-ink">
        Dipegang ({devices.length})
      </h2>
      {devices.length > 5 ? (
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            inputMode="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari SN atau IMEI"
            aria-label="Cari SN atau IMEI"
            className="pl-11"
          />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p className="rounded-3xl border border-border bg-card p-5 text-center text-muted-foreground">
          Tidak ada SN yang cocok dengan “{q}”.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((d) => {
            const req = byDevice.get(d.id)
            return (
              <li key={d.id} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-mono font-medium text-ink tabular-nums break-all">{d.sn}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {d.material ?? "Modem"} · sejak {d.since}
                    </span>
                  </div>
                  {req ? (
                    <Badge variant="warning" className="shrink-0">
                      <Clock /> {req.type === "transfer" ? "Transfer" : "Retur"}
                    </Badge>
                  ) : null}
                </div>
                {req ? (
                  <div className="flex flex-col gap-1 rounded-2xl bg-warning px-3.5 py-2.5">
                    <span className="text-sm text-warning-foreground">
                      {req.type === "transfer"
                        ? `Menunggu ${req.to} menekan Terima (diajukan ${req.createdAt}).`
                        : `Menunggu admin scan di gudang (diajukan ${req.createdAt}).`}
                    </span>
                    <CancelRequestButton request={req} sn={d.sn} />
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <TransferDialog device={d} targets={targets} />
                    <ReturnDialog device={d} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
