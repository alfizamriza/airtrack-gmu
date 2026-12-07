"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Check, Loader2, X } from "lucide-react"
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
import { respondTransfer } from "../actions"
import type { IncomingTransfer } from "./types"

function Respond({ t, accept }: { t: IncomingTransfer; accept: boolean }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant={accept ? "default" : "outline"} className="flex-1" />}>
        {accept ? <Check /> : <X />}
        {accept ? "Terima" : "Tolak"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {accept ? "Terima" : "Tolak"} modem {t.sn}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {accept
              ? `Tekan Terima hanya kalau modem fisiknya sudah Anda pegang. Setelah itu modem tercatat milik Anda, bukan ${t.from} lagi.`
              : `Modem tetap dipegang ${t.from}.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button
            variant={accept ? "default" : "destructive"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await respondTransfer({ id: t.id, accept })
                setOpen(false)
                if (r.ok) toast.success(r.message)
                else toast.error(r.message)
                router.refresh()
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {accept ? "Ya, terima" : "Tolak"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// F-13: transfer masuk menunggu konfirmasi sales tujuan
export function IncomingTransfers({ items }: { items: IncomingTransfer[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="transfer-masuk" className="flex flex-col gap-3">
      <h2 id="transfer-masuk" className="text-lg font-semibold tracking-tight text-ink">
        Transfer masuk
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((t) => (
          <li key={t.id} className="flex flex-col gap-3 rounded-3xl border-2 border-primary bg-tint p-4">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono font-medium text-ink tabular-nums break-all">{t.sn}</span>
              <span className="text-sm text-ink">Dari {t.from}</span>
              <span className="text-[13px] text-muted-foreground">
                {t.createdAt}
                {t.note ? ` · “${t.note}”` : ""}
              </span>
            </div>
            <div className="flex gap-2">
              <Respond t={t} accept={false} />
              <Respond t={t} accept />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
