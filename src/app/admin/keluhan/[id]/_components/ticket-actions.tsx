"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCheck, Loader2, PhoneCall, RotateCcw, Wrench } from "lucide-react"
import { cn } from "cn"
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
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { FOLLOWUP_CHANNEL_LABEL, type FollowupChannel, type TicketStatus } from "@/lib/customer"
import { confirmTicket, updateTicketStatus } from "../../actions"

type Target = "ditangani" | "menunggu_konfirmasi"

const STEP: Record<string, { to: Target; label: string; title: string; desc: string; icon: React.ElementType }[]> = {
  baru: [
    {
      to: "ditangani",
      label: "Mulai tangani",
      title: "Mulai tangani keluhan ini?",
      desc: "Status jadi Ditangani. Sales melihat perubahan ini di riwayat pelanggan.",
      icon: Wrench,
    },
    {
      to: "menunggu_konfirmasi",
      label: "Sudah diperbaiki",
      title: "Minta konfirmasi pelanggan?",
      desc: "Status jadi Menunggu konfirmasi dan sales pemilik pelanggan mendapat tugas follow-up hari ini.",
      icon: PhoneCall,
    },
  ],
  ditangani: [
    {
      to: "menunggu_konfirmasi",
      label: "Minta konfirmasi pelanggan",
      title: "Minta konfirmasi pelanggan?",
      desc: "Status jadi Menunggu konfirmasi dan sales pemilik pelanggan mendapat tugas follow-up hari ini.",
      icon: PhoneCall,
    },
  ],
  selesai: [
    {
      to: "ditangani",
      label: "Buka lagi",
      title: "Buka lagi tiket ini?",
      desc: "Status kembali Ditangani dan hitungan dibuka lagi bertambah satu.",
      icon: RotateCcw,
    },
  ],
}

function StatusDialog({
  id,
  from,
  step,
  adminNote,
  primary,
}: {
  id: number
  from: TicketStatus
  step: (typeof STEP)[string][number]
  adminNote: string
  primary: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [note, setNote] = React.useState(adminNote)
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()
  const Icon = step.icon

  function submit() {
    setError(undefined)
    setMessage(undefined)
    startTransition(async () => {
      const r = await updateTicketStatus({ id, from, to: step.to, admin_note: note })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        router.refresh()
        return
      }
      setError(r.fieldErrors?.admin_note?.[0])
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant={primary ? "default" : "outline"} />}>
        <Icon /> {step.label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{step.title}</DialogTitle>
          <DialogDescription>{step.desc}</DialogDescription>
        </DialogHeader>
        <Field
          id={`note-${step.to}`}
          label="Catatan admin (opsional)"
          hint="Terlihat oleh sales di riwayat keluhan."
          error={error}
        >
          <Textarea
            id={`note-${step.to}`}
            value={note}
            maxLength={500}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={!!error}
            disabled={pending}
          />
        </Field>
        <FormMessage message={message} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {step.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Chip({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-3 py-2 text-center font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
        checked ? "border-primary bg-tint text-ink" : "border-border bg-card text-muted-foreground"
      )}
    >
      <input type="radio" checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  )
}

// F-44: admin mencatat jawaban pelanggan (misalnya pelanggan menelepon kantor)
function ConfirmDialog({ id }: { id: number }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [result, setResult] = React.useState<"sudah_bisa" | "belum_bisa" | "">("")
  const [channel, setChannel] = React.useState<FollowupChannel>("telepon")
  const [notes, setNotes] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function submit() {
    setMessage(undefined)
    if (!result) {
      setError("Pilih hasil konfirmasi.")
      return
    }
    setError(undefined)
    startTransition(async () => {
      const r = await confirmTicket({ id, result, channel, notes })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        router.refresh()
        return
      }
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button />}>
        <CheckCheck /> Catat konfirmasi
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Catat konfirmasi pelanggan</DialogTitle>
          <DialogDescription>
            Biasanya dicatat sales lewat follow-up. Pakai ini jika pelanggan mengabari admin langsung. Tugas follow-up
            sales ikut ditutup.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Hasil</legend>
            <div className="grid grid-cols-2 gap-2">
              <Chip checked={result === "sudah_bisa"} onChange={() => setResult("sudah_bisa")}>
                WiFi sudah bisa
              </Chip>
              <Chip checked={result === "belum_bisa"} onChange={() => setResult("belum_bisa")}>
                WiFi belum bisa
              </Chip>
            </div>
            {error ? <p className="text-[13px] text-destructive">{error}</p> : null}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Lewat</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["wa", "telepon", "kunjungan"] as const).map((c) => (
                <Chip key={c} checked={channel === c} onChange={() => setChannel(c)}>
                  {FOLLOWUP_CHANNEL_LABEL[c]}
                </Chip>
              ))}
            </div>
          </fieldset>
          <Field id="confirm-notes" label="Catatan (opsional)">
            <Textarea
              id="confirm-notes"
              value={notes}
              maxLength={500}
              rows={3}
              onChange={(e) => setNotes(e.target.value)}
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
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TicketActions({ id, status, adminNote }: { id: number; status: TicketStatus; adminNote: string }) {
  if (status === "menunggu_konfirmasi") return <ConfirmDialog id={id} />
  const steps = STEP[status] ?? []
  return (
    <>
      {steps.map((s, i) => (
        <StatusDialog key={s.to} id={id} from={status} step={s} adminNote={adminNote} primary={i === 0} />
      ))}
    </>
  )
}
