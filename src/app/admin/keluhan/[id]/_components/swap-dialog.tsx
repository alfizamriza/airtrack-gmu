"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Repeat } from "lucide-react"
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
import { PhotoInput, type PhotoValue } from "@/components/form/photo-input"
import { SnScanner } from "@/components/sn-scanner"
import { uploadFieldPhoto } from "@/lib/photo"
import { snField } from "@/lib/validations/po"
import { swapTicketDevice } from "../../actions"

type Errors = { new_sn?: string; note?: string; photo?: string }

// F-45: tukar unit. Modem baru dari gudang atau stok sales pemilik pelanggan.
export function SwapDialog({
  ticketId,
  oldSn,
  salesName,
  userId,
}: {
  ticketId: number
  oldSn: string
  salesName: string
  userId: string
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [newSn, setNewSn] = React.useState("")
  const [note, setNote] = React.useState("")
  const [photo, setPhoto] = React.useState<PhotoValue | null>(null)
  const [uploadedPath, setUploadedPath] = React.useState<string | null>(null)
  const [errors, setErrors] = React.useState<Errors>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function onScan(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) {
      setErrors((e) => ({ ...e, new_sn: parsed.error.issues[0]?.message }))
      return
    }
    setNewSn(parsed.data)
    setErrors((e) => ({ ...e, new_sn: undefined }))
  }

  function submit() {
    const next: Errors = {}
    if (!newSn) next.new_sn = "Scan atau ketik SN modem baru."
    if (note.trim().length < 5) next.note = "Tulis alasan minimal 5 karakter."
    if (!photo) next.photo = "Ambil foto modem baru terpasang."
    setErrors(next)
    setMessage(undefined)
    if (next.new_sn || next.note || next.photo || !photo) return

    startTransition(async () => {
      let path = uploadedPath
      if (!path) {
        try {
          path = await uploadFieldPhoto(photo.file, userId, `tukar-${newSn}`)
          setUploadedPath(path)
        } catch (e) {
          setMessage(e instanceof Error ? e.message : "Foto gagal diunggah.")
          return
        }
      }
      const r = await swapTicketDevice({ ticket_id: ticketId, new_sn: newSn, note, photo_path: path })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setNewSn("")
        setNote("")
        setPhoto(null)
        setUploadedPath(null)
        router.refresh()
        return
      }
      setErrors({
        new_sn: r.fieldErrors?.new_sn?.[0],
        note: r.fieldErrors?.note?.[0],
        photo: r.fieldErrors?.photo_path?.[0],
      })
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Repeat /> Tukar unit
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tukar modem SN {oldSn}</DialogTitle>
          <DialogDescription>
            Modem lama jadi Perlu ke Mora (dikembalikan ke kantor Mora). Modem baru terjual ke pelanggan yang sama. Status
            laporan kembali Menunggu cocok, dan tiket menunggu konfirmasi pelanggan.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {newSn ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-tint p-4">
              <span className="flex flex-col">
                <span className="text-[13px] text-muted-foreground">SN modem baru</span>
                <span className="font-mono text-ink tabular-nums">{newSn}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setNewSn("")} disabled={pending}>
                Ganti
              </Button>
            </div>
          ) : (
            <SnScanner
              label="SN modem baru"
              hint={`Dari gudang, atau modem yang sedang dipegang ${salesName}.`}
              placeholder="Contoh: 323961966677"
              submitLabel="Pakai SN ini"
              onSubmit={onScan}
              error={errors.new_sn}
              autoFocus={false}
            />
          )}
          {newSn && errors.new_sn ? <p className="text-[13px] text-destructive">{errors.new_sn}</p> : null}
          <Field id="swap-note" label="Alasan" hint="Contoh: modem mati total, tidak bisa menyala." error={errors.note}>
            <Textarea
              id="swap-note"
              value={note}
              maxLength={300}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={!!errors.note}
              disabled={pending}
            />
          </Field>
          <PhotoInput
            id="swap-photo"
            label="Foto modem baru"
            hint="Label SN modem baru terlihat jelas."
            value={photo}
            onChange={(v) => {
              setPhoto(v)
              setUploadedPath(null)
            }}
            error={errors.photo}
            disabled={pending}
          />
          <FormMessage message={message} />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {uploadedPath && !pending ? "Kirim ulang" : "Tukar unit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
