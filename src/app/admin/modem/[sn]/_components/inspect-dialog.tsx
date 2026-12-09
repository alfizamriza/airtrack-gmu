"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ClipboardCheck, Loader2 } from "lucide-react"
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
import { useServerForm } from "@/hooks/use-server-form"
import { inspectReturnSchema } from "@/lib/validations/pickup"
import { inspectReturnedDevice } from "../../actions"

// F-54: cek fisik modem yang ditarik dari pelanggan (status retur_pelanggan)
export function InspectDialog({ sn, holderName }: { sn: string; holderName: string | null }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [isOk, setIsOk] = React.useState<boolean | null>(null)
  const [note, setNote] = React.useState("")
  const options = React.useMemo(
    () => ({
      onSuccess: () => {
        setOpen(false)
        router.refresh()
      },
    }),
    [router]
  )
  const { submit, errors, message, pending, reset } = useServerForm(inspectReturnSchema, inspectReturnedDevice, options)
  const [choiceError, setChoiceError] = React.useState<string>()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (isOk === null) {
      setChoiceError("Pilih hasil cek fisik.")
      return
    }
    setChoiceError(undefined)
    submit({ sn, is_ok: isOk, note })
  }

  const chip = (checked: boolean) =>
    cn(
      "flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-3 py-2 text-center text-[15px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
      checked ? "border-primary bg-tint text-ink" : "border-border bg-card text-muted-foreground"
    )

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return
        if (!o) {
          reset()
          setChoiceError(undefined)
        }
        setOpen(o)
      }}
    >
      <DialogTrigger render={<Button />}>
        <ClipboardCheck /> Cek fisik
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cek fisik SN {sn}</DialogTitle>
          <DialogDescription>
            Modem hasil penarikan{holderName ? `, sekarang dibawa ${holderName}` : ""}. Penjualan pelanggan lama ikut
            ditutup.
          </DialogDescription>
        </DialogHeader>
        <form id="inspect-form" noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Hasil</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className={chip(isOk === true)}>
                <input
                  type="radio"
                  name="inspect-result"
                  checked={isOk === true}
                  onChange={() => setIsOk(true)}
                  className="sr-only"
                />
                Layak, ke gudang
              </label>
              <label className={chip(isOk === false)}>
                <input
                  type="radio"
                  name="inspect-result"
                  checked={isOk === false}
                  onChange={() => setIsOk(false)}
                  className="sr-only"
                />
                Rusak
              </label>
            </div>
            {choiceError ? <p className="text-[13px] text-destructive">{choiceError}</p> : null}
          </fieldset>
          <Field
            id="inspect-note"
            label={isOk === false ? "Kerusakan" : "Catatan (opsional)"}
            hint={isOk === false ? "Contoh: adaptor hilang, port LAN patah." : "Contoh: lengkap dengan adaptor."}
            error={errors?.note?.[0]}
          >
            <Textarea
              id="inspect-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={!!errors?.note}
              disabled={pending}
            />
          </Field>
          <FormMessage message={message} />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button
            type="submit"
            form="inspect-form"
            variant={isOk === false ? "destructive" : "default"}
            disabled={pending}
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
