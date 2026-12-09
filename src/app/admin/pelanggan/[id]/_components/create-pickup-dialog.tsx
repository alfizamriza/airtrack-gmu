"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, PackageMinus } from "lucide-react"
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
import { useServerForm } from "@/hooks/use-server-form"
import { createPickupSchema } from "@/lib/validations/pickup"
import { createPickup } from "@/app/admin/penarikan/actions"

// Penarikan manual: pelanggan berhenti langganan, pindah rumah, atau modem harus diambil
export function CreatePickupDialog({ id, customerName, sn }: { id: number; customerName: string; sn: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const options = React.useMemo(
    () => ({
      onSuccess: () => {
        setOpen(false)
        router.refresh()
      },
    }),
    [router]
  )
  const { submit, errors, message, pending, reset } = useServerForm(createPickupSchema, createPickup, options)
  const fid = `cp-${id}`

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return
        if (!o) reset()
        setOpen(o)
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <PackageMinus /> Buat penarikan
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tarik modem {customerName}?</DialogTitle>
          <DialogDescription>
            SN <span className="font-mono">{sn}</span>. Penarikan masuk dengan status Perlu ditarik, lalu jadwalkan
            petugas di menu Penarikan.
          </DialogDescription>
        </DialogHeader>
        <form
          id={fid}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit({ field_sale_id: id, reason: String(new FormData(e.currentTarget).get("reason") ?? "") })
          }}
          className="flex flex-col gap-4"
        >
          <Field
            id={`${fid}-reason`}
            label="Alasan"
            hint="Contoh: berhenti langganan, pindah rumah ke luar area."
            error={errors?.reason?.[0]}
          >
            <Textarea id={`${fid}-reason`} name="reason" rows={3} maxLength={300} aria-invalid={!!errors?.reason} />
          </Field>
          <FormMessage message={message} />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="submit" form={fid} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Buat penarikan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
