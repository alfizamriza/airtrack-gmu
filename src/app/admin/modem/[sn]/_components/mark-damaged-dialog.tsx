"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Ban, Loader2 } from "lucide-react"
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
import { uploadFieldPhoto } from "@/lib/photo"
import { markDamaged } from "../../actions"

// F-15: tandai rusak dengan alasan + foto.
// Foto diunggah sekali; kalau RPC gagal, path yang sama dipakai lagi saat kirim ulang.
export function MarkDamagedDialog({ sn, userId, holderName }: { sn: string; userId: string; holderName: string | null }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const [photo, setPhoto] = React.useState<PhotoValue | null>(null)
  const [uploadedPath, setUploadedPath] = React.useState<string | null>(null)
  const [errors, setErrors] = React.useState<{ reason?: string; photo?: string }>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function changePhoto(v: PhotoValue | null) {
    setPhoto(v)
    setUploadedPath(null) // foto baru: unggah ulang
    setErrors((e) => ({ ...e, photo: undefined }))
  }

  function submit() {
    const next: typeof errors = {}
    if (reason.trim().length < 5) next.reason = "Tulis alasan minimal 5 karakter."
    if (!photo) next.photo = "Ambil foto modem rusak."
    setErrors(next)
    setMessage(undefined)
    if (next.reason || next.photo || !photo) return

    startTransition(async () => {
      let path = uploadedPath
      if (!path) {
        try {
          path = await uploadFieldPhoto(photo.file, userId, `rusak-${sn}`)
          setUploadedPath(path)
        } catch (e) {
          setMessage(e instanceof Error ? e.message : "Foto gagal diunggah.")
          return
        }
      }
      const r = await markDamaged({ sn, reason, photo_path: path })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setReason("")
        setPhoto(null)
        setUploadedPath(null)
        router.refresh()
        return
      }
      setErrors({ reason: r.fieldErrors?.reason?.[0], photo: r.fieldErrors?.photo_path?.[0] })
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Ban /> Tandai rusak
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tandai SN {sn} rusak?</DialogTitle>
          <DialogDescription>
            Status jadi Rusak dan pemegangnya dikosongkan
            {holderName ? ` (sekarang ${holderName})` : ""}. Permintaan transfer atau retur yang menunggu ikut
            dibatalkan.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field id="damaged-reason" label="Alasan" error={errors.reason} hint="Contoh: tidak mau menyala, port LAN patah.">
            <Textarea
              id="damaged-reason"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={!!errors.reason}
              disabled={pending}
            />
          </Field>
          <PhotoInput
            id="damaged-photo"
            label="Foto modem rusak"
            hint="Label SN dan kerusakan terlihat jelas."
            value={photo}
            onChange={changePhoto}
            error={errors.photo}
            disabled={pending}
          />
          <FormMessage message={message} />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button variant="destructive" disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {uploadedPath && !pending ? "Kirim ulang" : "Tandai rusak"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
