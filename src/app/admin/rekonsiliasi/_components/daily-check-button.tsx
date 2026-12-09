"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, PlayCircle } from "lucide-react"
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
import { FormMessage } from "@/components/form/field"
import { runDailyChecks } from "../actions"

// Cek harian manual. Belum ada jadwal otomatis (pg_cron) sampai Tahap 4.
export function DailyCheckButton({ staleDays, pickupDays }: { staleDays: number; pickupDays: number }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  function run() {
    setMessage(undefined)
    startTransition(async () => {
      const r = await runDailyChecks()
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        router.refresh()
        return
      }
      setMessage(r.message)
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant="outline" />}>
        <PlayCircle /> Jalankan cek sekarang
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Jalankan cek harian sekarang?</AlertDialogTitle>
          <AlertDialogDescription render={<div />}>
            <p>Cek ini melakukan dua hal sekaligus:</p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
              <li>
                Penjualan yang sudah lebih dari {staleDays} hari tapi belum muncul di laporan MyRepublic dicatat sebagai
                pengecualian <strong className="font-medium text-ink">Belum di laporan</strong>.
              </li>
              <li>
                Modem <strong className="font-medium text-ink">sewa</strong> yang Suspended/Terminated, belum PAID, dan
                sudah lebih dari {pickupDays} hari sejak periode tagihan terakhir{" "}
                <strong className="font-medium text-ink">masuk daftar perlu ditarik</strong>, dan sales pemiliknya
                mendapat tugas follow-up tawar perpanjangan.
              </li>
            </ul>
            <p className="mt-2">
              Modem dengan keluhan terbuka atau yang sudah ada di daftar penarikan dilewati. Aman dijalankan lebih dari
              sekali sehari: temuan yang sama tidak dicatat dua kali.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormMessage message={message} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
          <Button disabled={pending} onClick={run}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Jalankan cek
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
