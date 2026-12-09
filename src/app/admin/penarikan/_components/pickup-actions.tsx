"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CalendarClock, Loader2, RotateCcw, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import type { PickupStatus } from "@/lib/customer"
import type { ActionResult } from "@/lib/action-result"
import { cancelPickup, reopenPickup, schedulePickup } from "../actions"

function useAction() {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<string>()
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>()
  function run(fn: () => Promise<ActionResult>, onOk: () => void) {
    setMessage(undefined)
    setFieldErrors(undefined)
    startTransition(async () => {
      const r = await fn()
      if (r.ok) {
        toast.success(r.message)
        onOk()
        router.refresh()
        return
      }
      setFieldErrors(r.fieldErrors)
      setMessage(r.message)
    })
  }
  return { pending, message, fieldErrors, run }
}

function ScheduleDialog({
  id,
  customerName,
  petugas,
  current,
  today,
  tawarOpen,
}: {
  id: number
  customerName: string
  petugas: Option[]
  current: { assignedTo: string | null; scheduledAt: string | null }
  today: string
  tawarOpen: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [assignedTo, setAssignedTo] = React.useState(current.assignedTo ?? "")
  const [date, setDate] = React.useState(current.scheduledAt ?? today)
  const [note, setNote] = React.useState("")
  const { pending, message, fieldErrors, run } = useAction()
  const [localError, setLocalError] = React.useState<string>()

  function submit() {
    if (!assignedTo) return setLocalError("Pilih petugas.")
    setLocalError(undefined)
    run(
      () => schedulePickup({ id, assigned_to: assignedTo, scheduled_at: date, note }),
      () => setOpen(false)
    )
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button size="sm" variant={current.assignedTo ? "outline" : "default"} />}>
        <CalendarClock /> {current.assignedTo ? "Ubah jadwal" : "Jadwalkan"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Jadwalkan penarikan {customerName}</DialogTitle>
          <DialogDescription>
            Petugas boleh sales aktif mana pun. Petugas melihat alamat dan SN pelanggan ini di tab Penarikan sampai
            penarikan selesai.
          </DialogDescription>
        </DialogHeader>
        {tawarOpen ? (
          <p className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
            Follow-up tawar perpanjangan belum dicatat sales. Penarikan sebaiknya menunggu hasilnya.
          </p>
        ) : null}
        <div className="flex flex-col gap-4">
          <Field id={`pk-petugas-${id}`} label="Petugas" error={localError ?? fieldErrors?.assigned_to?.[0]}>
            <SelectField
              id={`pk-petugas-${id}`}
              name="assigned_to"
              options={petugas}
              value={assignedTo}
              onValueChange={setAssignedTo}
              invalid={!!(localError ?? fieldErrors?.assigned_to)}
              placeholder="Pilih petugas"
              disabled={pending}
            />
          </Field>
          <Field id={`pk-date-${id}`} label="Tanggal" error={fieldErrors?.scheduled_at?.[0]}>
            <Input
              id={`pk-date-${id}`}
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="tabular-nums"
              disabled={pending}
            />
          </Field>
          <Field id={`pk-note-${id}`} label="Catatan untuk petugas (opsional)" error={fieldErrors?.note?.[0]}>
            <Textarea
              id={`pk-note-${id}`}
              value={note}
              rows={2}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              disabled={pending}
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
            Simpan jadwal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ id, customerName }: { id: number; customerName: string }) {
  const [open, setOpen] = React.useState(false)
  const [note, setNote] = React.useState("")
  const { pending, message, fieldErrors, run } = useAction()

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button size="sm" variant="ghost" />}>
        <XCircle /> Batalkan
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan penarikan {customerName}?</DialogTitle>
          <DialogDescription>
            Contoh: pelanggan sudah membayar. Tugas follow-up tawar perpanjangan ikut ditutup. Cek harian bisa membuat
            penarikan baru kalau laporan berikutnya masih menunjukkan layanan berhenti.
          </DialogDescription>
        </DialogHeader>
        <Field id={`pk-cancel-${id}`} label="Alasan" error={fieldErrors?.note?.[0]}>
          <Textarea
            id={`pk-cancel-${id}`}
            value={note}
            rows={3}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={!!fieldErrors?.note}
            disabled={pending}
          />
        </Field>
        <FormMessage message={message} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Kembali
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(
                () => cancelPickup({ id, note }),
                () => setOpen(false)
              )
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Batalkan penarikan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReopenDialog({ id, customerName }: { id: number; customerName: string }) {
  const [open, setOpen] = React.useState(false)
  const { pending, message, run } = useAction()
  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        <RotateCcw /> Buka lagi
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buka lagi penarikan {customerName}?</DialogTitle>
          <DialogDescription>
            Status kembali Perlu ditarik dan masa tunggu perpanjangan (kalau ada) dihapus. Setelah itu jadwalkan
            petugas.
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={message} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Kembali
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              run(
                () => reopenPickup({ id }),
                () => setOpen(false)
              )
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Buka lagi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PickupActions({
  id,
  status,
  customerName,
  petugas,
  assignedTo,
  scheduledAt,
  today,
  tawarOpen,
}: {
  id: number
  status: PickupStatus
  customerName: string
  petugas: Option[]
  assignedTo: string | null
  scheduledAt: string | null
  today: string
  tawarOpen: boolean
}) {
  if (status === "perlu_ditarik" || status === "dijadwalkan") {
    return (
      <div className="relative z-10 flex flex-wrap gap-1.5">
        <ScheduleDialog
          id={id}
          customerName={customerName}
          petugas={petugas}
          current={{ assignedTo, scheduledAt }}
          today={today}
          tawarOpen={tawarOpen}
        />
        <CancelDialog id={id} customerName={customerName} />
      </div>
    )
  }
  if (status === "gagal" || status === "batal") {
    return (
      <div className="relative z-10">
        <ReopenDialog id={id} customerName={customerName} />
      </div>
    )
  }
  return null
}
