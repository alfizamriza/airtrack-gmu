"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { cancelSale } from "../../actions"

export function CancelSaleDialog({
  saleId,
  sn,
  customerName,
  salesName,
}: {
  saleId: number
  sn: string
  customerName: string
  salesName: string
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function submit() {
    if (reason.trim().length < 5) {
      setError("Tulis alasan minimal 5 karakter.")
      return
    }
    setError(undefined)
    setMessage(undefined)
    startTransition(async () => {
      const r = await cancelSale({ id: saleId, reason, sn })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        setReason("")
        router.refresh()
        return
      }
      setError(r.fieldErrors?.reason?.[0])
      setMessage(r.message)
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
        <RotateCcw /> Batalkan penjualan
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Batalkan penjualan ke {customerName}?</AlertDialogTitle>
          <AlertDialogDescription>
            Modem {sn} kembali berstatus Dibawa sales dan dipegang {salesName}. Jadwal follow-up penjualan ini
            ditutup. Data penjualan tetap tersimpan dengan status Dibatalkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field id={`cancel-reason-${saleId}`} label="Alasan pembatalan" error={error} hint="Contoh: salah input SN, pelanggan batal pasang.">
          <Textarea
            id={`cancel-reason-${saleId}`}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={!!error}
            disabled={pending}
          />
        </Field>
        <FormMessage message={message} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button variant="destructive" disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Batalkan penjualan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
