"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, MessageSquareWarning } from "lucide-react"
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
import { SelectField } from "@/components/form/select-field"
import { TICKET_CATEGORIES, TICKET_CATEGORY_LABEL, type TicketCategory } from "@/lib/customer"
import { createTicketSchema } from "@/lib/validations/ticket"
import { createTicketAdmin } from "@/app/admin/keluhan/actions"

// F-41: admin membuat tiket (contoh: pelanggan menelepon kantor)
export function CreateTicketDialog({ id, customerName }: { id: number; customerName: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [category, setCategory] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [errors, setErrors] = React.useState<{ category?: string; description?: string }>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function submit() {
    setMessage(undefined)
    const input = { field_sale_id: id, category: (category || undefined) as TicketCategory | undefined, description }
    const parsed = createTicketSchema.safeParse(input)
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const i of parsed.error.issues) {
        const k = i.path[0]
        if (k === "category" || k === "description") next[k] ??= i.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    startTransition(async () => {
      const r = await createTicketAdmin({ field_sale_id: id, category: category as TicketCategory, description })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        if (r.data) router.push(`/admin/keluhan/${r.data.id}`)
        return
      }
      setErrors({ category: r.fieldErrors?.category?.[0], description: r.fieldErrors?.description?.[0] })
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant="outline" />}>
        <MessageSquareWarning /> Buat keluhan
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keluhan baru untuk {customerName}</DialogTitle>
          <DialogDescription>
            Tiket masuk dengan status Baru. Sales pemilik pelanggan melihatnya di riwayat.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field id={`tc-cat-${id}`} label="Jenis keluhan" error={errors.category}>
            <SelectField
              id={`tc-cat-${id}`}
              name="category"
              options={TICKET_CATEGORIES.map((c) => ({ value: c, label: TICKET_CATEGORY_LABEL[c] }))}
              value={category}
              onValueChange={setCategory}
              invalid={!!errors.category}
              placeholder="Pilih jenis"
              disabled={pending}
            />
          </Field>
          <Field id={`tc-desc-${id}`} label="Deskripsi" error={errors.description}>
            <Textarea
              id={`tc-desc-${id}`}
              value={description}
              rows={4}
              maxLength={1000}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={!!errors.description}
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
            Buat keluhan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
