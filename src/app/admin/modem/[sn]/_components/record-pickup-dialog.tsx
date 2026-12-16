"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, PackageX } from "lucide-react"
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
import { PhotoInput, type PhotoValue } from "@/components/form/photo-input"
import { todayWib } from "@/lib/format"
import { uploadFieldPhoto } from "@/lib/photo"
import { recordPickupByAdmin } from "../../actions"

type Errors = { picked_on?: string; note?: string; photo?: string }

// Admin mencatat modem yang sudah ditarik dari pelanggan tanpa lewat tugas penarikan sales.
// Modem jadi "Retur pelanggan"; setelah itu Cek fisik seperti biasa.
export function RecordPickupDialog({
  sn,
  userId,
  customerName,
}: {
  sn: string
  userId: string
  customerName: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pickedOn, setPickedOn] = React.useState("")
  const [today, setToday] = React.useState("")
  const [note, setNote] = React.useState("")
  const [photo, setPhoto] = React.useState<PhotoValue | null>(null)
  const [uploadedPath, setUploadedPath] = React.useState<string | null>(null)
  const [errors, setErrors] = React.useState<Errors>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function onOpenChange(o: boolean) {
    if (pending) return
    if (o) {
      // Jam dibaca saat dialog dibuka (bukan saat render server)
      const t = todayWib()
      setToday(t)
      setPickedOn((v) => v || t)
    }
    setOpen(o)
  }

  function submit() {
    const next: Errors = {}
    if (!pickedOn) next.picked_on = "Pilih tanggal tarik."
    else if (pickedOn > today) next.picked_on = "Tanggal tidak boleh di masa depan."
    if (note.trim().length < 5) next.note = "Tulis catatan minimal 5 karakter."
    setErrors(next)
    setMessage(undefined)
    if (next.picked_on || next.note) return

    startTransition(async () => {
      let path = uploadedPath ?? ""
      if (photo && !uploadedPath) {
        try {
          path = await uploadFieldPhoto(photo.file, userId, `tarik-${sn}`)
          setUploadedPath(path)
        } catch (e) {
          setMessage(e instanceof Error ? e.message : "Foto gagal diunggah.")
          return
        }
      }
      const r = await recordPickupByAdmin({ sn, picked_on: pickedOn, note, photo_path: path })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setNote("")
        setPhoto(null)
        setUploadedPath(null)
        router.refresh()
        return
      }
      setErrors({
        picked_on: r.fieldErrors?.picked_on?.[0],
        note: r.fieldErrors?.note?.[0],
        photo: r.fieldErrors?.photo_path?.[0],
      })
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" />}>
        <PackageX /> Catat sudah ditarik
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Catat SN {sn} sudah ditarik?</DialogTitle>
          <DialogDescription>
            Untuk modem yang sudah diambil dari pelanggan{customerName ? ` (${customerName})` : ""} tanpa lewat tugas
            penarikan sales. Status jadi Retur pelanggan dan follow-up pelanggan ini ditutup. Setelah itu lakukan Cek
            fisik: layak kembali ke gudang, tidak layak jadi rusak.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field id="rp-date" label="Tanggal ditarik" error={errors.picked_on}>
            <Input
              id="rp-date"
              type="date"
              value={pickedOn}
              max={today || undefined}
              onChange={(e) => setPickedOn(e.target.value)}
              className="w-48 tabular-nums"
              aria-invalid={!!errors.picked_on}
              disabled={pending}
            />
          </Field>
          <Field
            id="rp-note"
            label="Catatan"
            hint="Contoh: diambil teknisi MyRepublic, pelanggan pindah rumah."
            error={errors.note}
          >
            <Textarea
              id="rp-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={!!errors.note}
              disabled={pending}
            />
          </Field>
          <PhotoInput
            id="rp-photo"
            label="Foto modem (opsional)"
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
            Catat ditarik
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
