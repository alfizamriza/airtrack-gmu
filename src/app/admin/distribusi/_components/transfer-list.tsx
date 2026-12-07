"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Check, Inbox, Loader2, X } from "lucide-react"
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
import type { PendingRequest } from "./types"

function RespondButton({ request, accept }: { request: PendingRequest; accept: boolean }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant={accept ? "default" : "outline"} size="sm" />}>
        {accept ? <Check /> : <X />}
        {accept ? "Setujui" : "Tolak"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {accept ? "Setujui" : "Tolak"} transfer SN {request.sn}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {accept
              ? `Pemegang modem pindah dari ${request.from} ke ${request.to}. Biasanya sales tujuan yang menekan konfirmasi; setujui di sini hanya kalau modem sudah diterima ${request.to}.`
              : `Modem tetap dipegang ${request.from}.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
          <Button
            variant={accept ? "default" : "destructive"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await respondTransfer({ id: request.id, accept })
                setOpen(false)
                if (r.ok) toast.success(r.message)
                else toast.error(r.message)
                router.refresh()
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {accept ? "Setujui" : "Tolak transfer"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function TransferList({ requests }: { requests: PendingRequest[] }) {
  if (requests.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
        <Inbox className="size-8" aria-hidden="true" />
        <p>Tidak ada transfer yang menunggu konfirmasi.</p>
      </div>
    )
  }

  return (
    <section aria-label="Transfer menunggu" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
      <p className="text-sm text-muted-foreground">
        Transfer menunggu sales tujuan menekan konfirmasi di HP-nya. Admin bisa menyetujui atau menolak
        kalau sales tujuan berhalangan.
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-mono text-sm font-medium text-ink tabular-nums break-all">{r.sn}</span>
              <span className="flex flex-wrap items-center gap-1 text-sm text-ink">
                {r.from} <ArrowRight className="size-4 text-muted-foreground" aria-label="ke" /> {r.to}
              </span>
              <span className="text-[13px] text-muted-foreground">
                Diajukan {r.createdAt}
                {r.note ? ` · “${r.note}”` : ""}
              </span>
            </div>
            <div className="flex shrink-0 gap-2">
              <RespondButton request={r} accept={false} />
              <RespondButton request={r} accept />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
