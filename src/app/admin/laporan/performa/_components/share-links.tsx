"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Copy, Link2, Loader2, Unlink } from "lucide-react"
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
import { formatDate, formatDateTime } from "@/lib/format"
import { createShareLink, revokeShareLink } from "../actions"

export type ShareLink = { token: string; created_at: string; expires_at: string; creator: string | null }

function linkUrl(token: string) {
  return `${window.location.origin}/r/${token}`
}

async function copy(token: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(linkUrl(token))
    return true
  } catch {
    return false
  }
}

function RevokeButton({ token }: { token: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
        <Unlink /> Cabut
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cabut link ini?</AlertDialogTitle>
          <AlertDialogDescription>
            Siapa pun yang membuka link ini tidak bisa melihat laporan lagi. Tindakan ini tidak bisa dibatalkan; buat
            link baru bila perlu.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await revokeShareLink({ token })
                if (r.ok) {
                  toast.success(r.message)
                  setOpen(false)
                  router.refresh()
                } else toast.error(r.message)
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Cabut link
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// Link baca publik /r/<token>: rekap angka dan nama sales saja
export function ShareLinks({ period, links }: { period: string; links: ShareLink[] }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()

  function create() {
    startTransition(async () => {
      const r = await createShareLink({ period })
      if (!r.ok || !r.data) {
        toast.error(r.message ?? "Link gagal dibuat. Coba lagi.")
        return
      }
      const copied = await copy(r.data.token)
      toast.success(copied ? "Link dibuat dan disalin." : "Link dibuat. Salin dari daftar di bawah.")
      router.refresh()
    })
  }

  return (
    <section
      aria-labelledby="share-links"
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6 print:hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="share-links" className="text-lg font-semibold tracking-tight text-ink">
            Bagikan link
          </h2>
          <p className="text-sm text-muted-foreground">
            Bisa dibuka tanpa login. Isinya hanya rekap angka dan nama sales, tanpa data pelanggan, SN, atau nomor HP.
            Berlaku sampai akhir bulan berikutnya.
          </p>
        </div>
        <Button onClick={create} disabled={pending} className="shrink-0">
          {pending ? <Loader2 className="animate-spin" /> : <Link2 />}
          Buat link
        </Button>
      </div>

      {links.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada link aktif untuk periode ini.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
          {links.map((l) => (
            <li key={l.token} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-mono text-sm text-ink">/r/{l.token.slice(0, 12)}…</span>
                <span className="text-[13px] text-muted-foreground">
                  Dibuat {formatDateTime(l.created_at)}
                  {l.creator ? ` oleh ${l.creator}` : ""} · berlaku s/d {formatDate(new Date(new Date(l.expires_at).getTime() - 1))}
                </span>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () =>
                    (await copy(l.token)) ? toast.success("Link disalin.") : toast.error("Gagal menyalin. Salin manual.")
                  }
                >
                  <Copy /> Salin
                </Button>
                <RevokeButton token={l.token} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
