"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowRightLeft, Loader2 } from "lucide-react"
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
import { Field, FormMessage } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import { reassignCustomer } from "../../actions"

// F-57: pindahkan pelanggan ke sales lain (misalnya sales keluar)
export function ReassignDialog({
  id,
  customerName,
  currentSales,
  sales,
}: {
  id: number
  customerName: string
  currentSales: string | null // null = pelanggan lama tanpa sales
  sales: Option[]
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [salesId, setSalesId] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function submit() {
    if (!salesId) {
      setError("Pilih sales tujuan.")
      return
    }
    setError(undefined)
    setMessage(undefined)
    startTransition(async () => {
      const r = await reassignCustomer({ id, sales_id: salesId })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setSalesId("")
        router.refresh()
        return
      }
      setError(r.fieldErrors?.sales_id?.[0])
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger render={<Button variant="outline" />}>
        <ArrowRightLeft /> Pindah sales
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pindahkan {customerName}</DialogTitle>
          <DialogDescription>
            {currentSales ? `Sekarang dipegang ${currentSales}.` : "Pelanggan lama ini belum punya sales."} Pelanggan, follow-up terjadwal, dan tiket akan pindah ke sales baru.
            Pemindahan tercatat di riwayat modem.
          </DialogDescription>
        </DialogHeader>
        <Field id={`reassign-${id}`} label="Sales tujuan" error={error}>
          <SelectField
            id={`reassign-${id}`}
            name="sales_id"
            options={sales}
            value={salesId}
            onValueChange={setSalesId}
            invalid={!!error}
            placeholder="Pilih sales"
          />
        </Field>
        <FormMessage message={message} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Pindahkan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
