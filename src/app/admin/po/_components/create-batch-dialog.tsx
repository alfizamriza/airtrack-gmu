"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FormMessage } from "@/components/form/field"
import { formToObject, useServerForm } from "@/hooks/use-server-form"
import { batchSchema } from "@/lib/validations/po"
import { createBatch } from "../actions"

function todayLocal() {
  // Tanggal perangkat admin (WIB), format YYYY-MM-DD untuk input date
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date())
}

export function CreateBatchDialog() {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [today, setToday] = React.useState("")
  const { submit, errors, message, pending, reset } = useServerForm(batchSchema, createBatch, {
    onSuccess: (r) => {
      setOpen(false)
      if (r.data) router.push(`/admin/po/${r.data.id}`)
    },
  })
  const err = (k: string) => errors?.[k]?.[0]

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setToday(todayLocal())
      }}
      onOpenChangeComplete={(o) => {
        if (!o) reset()
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus /> Buat batch PO
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buat batch PO</DialogTitle>
          <DialogDescription>
            Setelah dibuat, Anda langsung masuk ke halaman scan modem untuk batch ini.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit(formToObject(e.currentTarget))
          }}
        >
          <FormMessage message={message} />
          <Field id="b-po" label="Nomor PO" error={err("po_number")}>
            <Input id="b-po" name="po_number" autoComplete="off" autoFocus className="font-mono" aria-invalid={!!err("po_number")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="b-date" label="Tanggal terima" error={err("received_at")}>
              {today ? (
                <Input id="b-date" name="received_at" type="date" defaultValue={today} aria-invalid={!!err("received_at")} />
              ) : (
                <Input id="b-date" name="received_at" type="date" aria-invalid={!!err("received_at")} />
              )}
            </Field>
            <Field id="b-qty" label="Jumlah diharapkan" error={err("qty_expected")}>
              <Input id="b-qty" name="qty_expected" inputMode="numeric" className="tabular-nums" aria-invalid={!!err("qty_expected")} />
            </Field>
          </div>
          <Field id="b-note" label="Catatan (opsional)" error={err("note")}>
            <Textarea id="b-note" name="note" rows={2} />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Buat dan mulai scan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
