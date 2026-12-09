"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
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
import { RECON_TYPE_LABEL, type ReconType } from "@/lib/recon"
import { resolveIssue } from "../actions"

// Opsi "terapkan perbaikan" hanya untuk jenis yang bisa diperbaiki otomatis oleh resolve_recon_issue
function applyOption(type: ReconType, cpeStatus: string | null): { label: string; description: string } | null {
  if (type === "sales_beda") {
    return {
      label: "Cocokkan ke penjualan sales",
      description: "Penjualan ditandai cocok dengan FAB ini. Modem yang masih Terjual menjadi Aktif dan riwayatnya dicatat.",
    }
  }
  if (type === "jenis_beda") {
    const target = cpeStatus ? (/rent/i.test(cpeStatus) ? "Sewa" : "Beli") : null
    return {
      label: target ? `Ikuti laporan (ubah ke ${target})` : "Ikuti laporan",
      description: `Jenis sewa/beli penjualan diubah mengikuti CPE Status laporan terbaru${cpeStatus ? ` (${cpeStatus})` : ""}.`,
    }
  }
  return null
}

export function ResolveDialog({
  id,
  type,
  sn,
  cpeStatus,
  canApply,
}: {
  id: number
  type: ReconType
  sn: string | null
  cpeStatus: string | null
  // false kalau penjualan terkait sudah dibatalkan / tidak ada
  canApply: boolean
}) {
  const router = useRouter()
  const option = canApply ? applyOption(type, cpeStatus) : null
  const [open, setOpen] = React.useState(false)
  const [apply, setApply] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()
  const noteId = `resolve-note-${id}`

  function submit() {
    if (note.trim().length < 5) {
      setError("Tulis catatan minimal 5 karakter.")
      return
    }
    setError(undefined)
    setMessage(undefined)
    startTransition(async () => {
      const r = await resolveIssue({ id, note, apply: option ? apply : false, sn })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setNote("")
        setApply(false)
        router.refresh()
        return
      }
      setError(r.fieldErrors?.note?.[0])
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button size="sm" />}>
        <CheckCircle2 /> Selesaikan
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Selesaikan pengecualian {RECON_TYPE_LABEL[type]}</DialogTitle>
          <DialogDescription>
            {sn ? `SN ${sn}. ` : null}
            Catatan wajib diisi dan tersimpan sebagai riwayat penyelesaian.
          </DialogDescription>
        </DialogHeader>

        {option ? (
          <fieldset className="flex flex-col gap-2" disabled={pending}>
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Tindakan</legend>
            {[
              { value: false, label: "Tutup dengan catatan saja", description: "Data penjualan dan modem tidak diubah." },
              { value: true, label: option.label, description: option.description },
            ].map((o) => (
              <label
                key={String(o.value)}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-2xl border p-4 has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
                  apply === o.value ? "border-primary bg-tint" : "border-border bg-card"
                )}
              >
                <input
                  type="radio"
                  name={`resolve-apply-${id}`}
                  checked={apply === o.value}
                  onChange={() => setApply(o.value)}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">{o.label}</span>
                  <span className="text-[13px] text-muted-foreground">{o.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}

        <Field
          id={noteId}
          label="Catatan penyelesaian"
          error={error}
          hint="Contoh: modem dijual titip lewat sales lain, sudah dikonfirmasi ke ASM."
        >
          <Textarea
            id={noteId}
            value={note}
            maxLength={500}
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
            {option && apply ? "Terapkan dan selesaikan" : "Selesaikan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
