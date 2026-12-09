"use client"

import * as React from "react"
import Link from "next/link"
import { ClipboardCheck, Loader2, MessageCircle, MessageSquareWarning, Phone } from "lucide-react"
import { cn } from "cn"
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
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { useServerForm } from "@/hooks/use-server-form"
import {
  FOLLOWUP_CHANNEL_LABEL,
  FOLLOWUP_RESULT_LABEL,
  FOLLOWUP_TYPE_LABEL,
  type FollowupChannel,
  type FollowupResult,
  type FollowupType,
} from "@/lib/customer"
import { recordFollowupSchema } from "@/lib/validations/followup"
import { markFollowupContact, recordFollowup } from "../actions"

export type FollowupTask = {
  id: number
  type: FollowupType
  dueLabel: string // DD/MM/YYYY
  overdue: boolean
  channel: FollowupChannel | null
  contactedLabel: string | null // DD/MM/YYYY HH:mm
  customer: {
    id: number
    name: string
    phone: string | null
    address: string
    plan: string | null
  } | null
  waHref: string | null
  telHref: string | null
}

const RESULT_OPTIONS: Record<"umum" | "konfirmasi", FollowupResult[]> = {
  umum: ["respon", "tidak_respon"],
  konfirmasi: ["sudah_bisa", "belum_bisa", "tidak_respon"],
}
const CHANNELS: FollowupChannel[] = ["wa", "telepon", "kunjungan"]

function Chip({
  name,
  checked,
  onChange,
  children,
  className,
}: {
  name: string
  checked: boolean
  onChange: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-3 py-2 text-center text-[15px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
        checked ? "border-primary bg-tint text-ink" : "border-border bg-card text-muted-foreground",
        className
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  )
}

function RecordDialog({
  task,
  today,
  open,
  onOpenChange,
}: {
  task: FollowupTask
  today: string
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const [result, setResult] = React.useState<FollowupResult | "">("")
  const [channel, setChannel] = React.useState<FollowupChannel>(task.channel ?? "wa")
  const [rating, setRating] = React.useState("")
  const [willRenew, setWillRenew] = React.useState(false)
  const options = React.useMemo(() => ({ onSuccess: () => onOpenChange(false) }), [onOpenChange])
  const { submit, errors, message, pending, reset } = useServerForm(recordFollowupSchema, recordFollowup, options)

  const isKonfirmasi = task.type === "konfirmasi_perbaikan"
  const responded = result === "respon" || result === "sudah_bisa" || result === "belum_bisa"
  const canRenew = task.type === "tawar_perpanjangan" && result === "respon"
  const fid = `fu-${task.id}`

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    submit({
      id: task.id,
      result: result || undefined,
      channel,
      notes: String(fd.get("notes") ?? ""),
      rating: responded ? rating : "",
      next_date: canRenew && willRenew ? "" : String(fd.get("next_date") ?? ""),
      will_renew: canRenew && willRenew,
    })
  }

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
          <DialogTitle>Catat hasil follow-up</DialogTitle>
          <DialogDescription>
            {FOLLOWUP_TYPE_LABEL[task.type]} · {task.customer?.name ?? "Pelanggan"}
          </DialogDescription>
        </DialogHeader>
        <form id={fid} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Hasil</legend>
            <div className={cn("grid gap-2", isKonfirmasi ? "grid-cols-1" : "grid-cols-2")}>
              {RESULT_OPTIONS[isKonfirmasi ? "konfirmasi" : "umum"].map((r) => (
                <Chip key={r} name={`${fid}-result`} checked={result === r} onChange={() => setResult(r)}>
                  {FOLLOWUP_RESULT_LABEL[r]}
                </Chip>
              ))}
            </div>
            {errors?.result?.[0] ? <p className="text-[13px] text-destructive">{errors.result[0]}</p> : null}
            {result === "tidak_respon" ? (
              <p className="text-[13px] text-muted-foreground">
                Tanpa tanggal berikutnya, tugas otomatis dijadwalkan ulang besok.
              </p>
            ) : null}
            {result === "belum_bisa" ? (
              <p className="text-[13px] text-muted-foreground">Tiket keluhan kembali ke admin untuk ditangani.</p>
            ) : null}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Dihubungi lewat</legend>
            <div className="grid grid-cols-3 gap-2">
              {CHANNELS.map((c) => (
                <Chip key={c} name={`${fid}-channel`} checked={channel === c} onChange={() => setChannel(c)}>
                  {FOLLOWUP_CHANNEL_LABEL[c]}
                </Chip>
              ))}
            </div>
          </fieldset>

          {canRenew ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Mau perpanjang?</legend>
              <div className="grid grid-cols-2 gap-2">
                <Chip name={`${fid}-renew`} checked={willRenew} onChange={() => setWillRenew(true)}>
                  Ya, perpanjang
                </Chip>
                <Chip name={`${fid}-renew`} checked={!willRenew} onChange={() => setWillRenew(false)}>
                  Belum
                </Chip>
              </div>
              {willRenew ? (
                <p className="text-[13px] text-muted-foreground">
                  Penarikan modem dibatalkan dan tidak masuk daftar tarik lagi selama masa tunggu.
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {responded ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[13px] font-medium text-muted-foreground">
                Rating pelanggan (opsional)
              </legend>
              <div className="grid grid-cols-5 gap-2">
                {["1", "2", "3", "4", "5"].map((n) => (
                  <Chip
                    key={n}
                    name={`${fid}-rating`}
                    checked={rating === n}
                    onChange={() => setRating(rating === n ? "" : n)}
                    className="tabular-nums"
                  >
                    {n}
                  </Chip>
                ))}
              </div>
              {errors?.rating?.[0] ? <p className="text-[13px] text-destructive">{errors.rating[0]}</p> : null}
            </fieldset>
          ) : null}

          <Field
            id={`${fid}-notes`}
            label="Catatan (opsional)"
            hint="Kendala, janji bayar, atau hal lain yang perlu diingat."
            error={errors?.notes?.[0]}
          >
            <Textarea id={`${fid}-notes`} name="notes" rows={3} maxLength={500} aria-invalid={!!errors?.notes} />
          </Field>

          {canRenew && willRenew ? null : (
            <Field
              id={`${fid}-next`}
              label="Follow-up berikutnya (opsional)"
              hint="Isi jika pelanggan perlu dihubungi lagi."
              error={errors?.next_date?.[0]}
            >
              <Input
                id={`${fid}-next`}
                name="next_date"
                type="date"
                min={today}
                className="tabular-nums"
                aria-invalid={!!errors?.next_date}
              />
            </Field>
          )}
          <FormMessage message={message ?? errors?.will_renew?.[0]} />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" form={fid} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// F-38, F-39: satu tugas follow-up
export function FollowupCard({ task, today }: { task: FollowupTask; today: string }) {
  const [open, setOpen] = React.useState(false)
  const [, startTransition] = React.useTransition()

  function markContact(channel: "wa" | "telepon") {
    startTransition(async () => {
      const r = await markFollowupContact({ id: task.id, channel })
      if (!r.ok && r.message) toast.error(r.message)
    })
  }

  const c = task.customer
  return (
    <li className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-primary-strong">{FOLLOWUP_TYPE_LABEL[task.type]}</span>
        <Badge variant={task.overdue ? "danger" : "neutral"} className="tabular-nums">
          {task.overdue ? `Lewat ${task.dueLabel}` : task.dueLabel}
        </Badge>
      </div>
      {c ? (
        <Link
          href={`/sales/pelanggan/${c.id}`}
          className="-m-1 flex flex-col gap-0.5 rounded-2xl p-1 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <span className="text-lg font-semibold tracking-tight text-ink">{c.name}</span>
          <span className="text-sm text-muted-foreground">{c.address}</span>
          <span className="text-[13px] text-muted-foreground">
            <span className="font-mono tabular-nums">{c.phone ?? "HP belum ada"}</span>
            {c.plan ? ` · ${c.plan}` : null}
          </span>
        </Link>
      ) : (
        <span className="text-sm text-muted-foreground">Data pelanggan tidak bisa dibuka.</span>
      )}
      {task.contactedLabel ? (
        <p className="text-[13px] text-muted-foreground">
          Dihubungi {task.contactedLabel}
          {task.channel ? ` lewat ${FOLLOWUP_CHANNEL_LABEL[task.channel]}` : null}. Jangan lupa catat hasilnya.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {task.waHref ? (
          <Button
            variant="outline"
            size="lg"
            render={<a href={task.waHref} target="_blank" rel="noopener noreferrer" />}
            nativeButton={false}
            onClick={() => markContact("wa")}
          >
            <MessageCircle /> WhatsApp
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            <MessageCircle /> Nomor tidak valid
          </Button>
        )}
        {task.telHref ? (
          <Button
            variant="outline"
            size="lg"
            render={<a href={task.telHref} />}
            nativeButton={false}
            onClick={() => markContact("telepon")}
          >
            <Phone /> Telepon
          </Button>
        ) : (
          <Button variant="outline" size="lg" disabled>
            <Phone /> Telepon
          </Button>
        )}
      </div>
      <Button size="lg" onClick={() => setOpen(true)}>
        <ClipboardCheck /> Catat hasil
      </Button>
      {c && task.type !== "konfirmasi_perbaikan" ? (
        <Button variant="ghost" render={<Link href={`/sales/keluhan/baru?pelanggan=${c.id}`} />} nativeButton={false}>
          <MessageSquareWarning /> Ada kendala? Laporkan keluhan
        </Button>
      ) : null}
      <RecordDialog task={task} today={today} open={open} onOpenChange={setOpen} />
    </li>
  )
}
