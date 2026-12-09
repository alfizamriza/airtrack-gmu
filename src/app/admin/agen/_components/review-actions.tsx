"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { BadgeCheck, Loader2, RotateCcw, X } from "lucide-react"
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
import type { AgentRecruitStatus } from "@/lib/agent"
import { reviewAgentRecruit } from "../actions"

function useReview(id: number, onDone?: () => void) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const run = (status: AgentRecruitStatus) =>
    startTransition(async () => {
      const r = await reviewAgentRecruit({ id, status })
      if (r.ok) {
        toast.success(r.message)
        onDone?.()
        router.refresh()
      } else toast.error(r.message)
    })
  return { pending, run }
}

function ConfirmButton({
  id,
  status,
  trigger,
  title,
  description,
  confirmLabel,
  destructive,
}: {
  id: number
  status: AgentRecruitStatus
  trigger: React.ReactNode
  title: string
  description: string
  confirmLabel: string
  destructive?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const { pending, run } = useReview(id, () => setOpen(false))
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button size="sm" variant="ghost" />}>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={() => run(status)}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// Verifikasi langsung; tolak dan kembalikan ke calon pakai konfirmasi
export function ReviewActions({ id, status, name }: { id: number; status: AgentRecruitStatus; name: string }) {
  const { pending, run } = useReview(id)

  if (status === "calon") {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" disabled={pending} onClick={() => run("terverifikasi")}>
          {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck />}
          Verifikasi
        </Button>
        <ConfirmButton
          id={id}
          status="ditolak"
          trigger={
            <>
              <X /> Tolak
            </>
          }
          title={`Tolak calon agen ${name}?`}
          description="Agen yang ditolak tidak dihitung di laporan. Nomor HP-nya bisa dicatat lagi nanti."
          confirmLabel="Tolak"
          destructive
        />
      </div>
    )
  }

  return (
    <ConfirmButton
      id={id}
      status="calon"
      trigger={
        <>
          <RotateCcw /> Batalkan keputusan
        </>
      }
      title={`Kembalikan ${name} ke menunggu verifikasi?`}
      description={
        status === "terverifikasi"
          ? "Agen ini tidak lagi dihitung di laporan performa sampai diverifikasi ulang. Tanggal verifikasi baru mengikuti hari verifikasi ulang."
          : "Calon agen bisa diverifikasi atau ditolak lagi."
      }
      confirmLabel="Kembalikan"
    />
  )
}
