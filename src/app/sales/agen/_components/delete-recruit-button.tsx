"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Trash2 } from "lucide-react"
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
import { deleteAgentRecruit } from "../actions"

// Hapus calon agen yang salah catat (hanya selama belum diverifikasi)
export function DeleteRecruitButton({ id, name }: { id: number; name: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button size="sm" variant="ghost" />}>
        <Trash2 /> Hapus
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus calon agen {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Data ini belum diverifikasi admin dan akan hilang dari daftar Anda.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await deleteAgentRecruit({ id })
                if (r.ok) {
                  toast.success(r.message)
                  setOpen(false)
                  router.refresh()
                } else toast.error(r.message)
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Hapus
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
