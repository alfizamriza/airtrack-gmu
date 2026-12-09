"use client"

import * as React from "react"
import { CloudOff, PencilLine, RefreshCw, Trash2, TriangleAlert } from "lucide-react"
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
import { formatDateTime } from "@/lib/format"
import { deleteQueuedSale, putQueuedSale, requestSync, useQueuedSales, type QueuedSale } from "@/lib/offline-sales"
import { EMPTY_CUSTOMER, parseDraft, useStoredDraft, writeDraft, type Customer, type WizardStep } from "./draft"

function DeleteButton({ item }: { item: QueuedSale }) {
  const [open, setOpen] = React.useState(false)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
        <Trash2 /> Hapus
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus penjualan {item.sn} dari HP?</AlertDialogTitle>
          <AlertDialogDescription>
            Data pelanggan {item.input.customer_name} dan fotonya dihapus dari HP ini dan tidak akan dikirim. Modem
            tetap tercatat Anda pegang.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Kembali</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={async () => {
              await deleteQueuedSale(item.id)
              setOpen(false)
              toast.success("Dihapus dari HP.")
            }}
          >
            Hapus
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// Langkah form yang perlu diperbaiki, dari jenis penolakan server
function stepFor(item: QueuedSale): WizardStep {
  if (item.step === "location") return 3
  if (item.step === "photo") return 4
  return 2
}

// F-23: daftar penjualan yang tersimpan di HP (menunggu sinyal / ditolak server)
export function OfflineQueue({ userId }: { userId: string }) {
  const items = useQueuedSales(userId)
  const hasDraft = !!parseDraft(useStoredDraft(userId))
  if (items.length === 0) return null

  async function retry(item: QueuedSale) {
    await putQueuedSale({ ...item, status: "menunggu", message: undefined, step: undefined, fieldErrors: undefined })
    if (!navigator.onLine) toast.info("Akan dikirim otomatis begitu ada sinyal.")
    requestSync()
  }

  // Pindahkan ke form sebagai draf (foto sudah terunggah, jadi cukup path-nya)
  async function fix(item: QueuedSale) {
    const customer = Object.fromEntries(
      (Object.keys(EMPTY_CUSTOMER) as (keyof Customer)[]).map((k) => [k, item.input[k] ?? EMPTY_CUSTOMER[k]])
    ) as Customer
    writeDraft(userId, {
      v: 1,
      sn: item.sn,
      material: null,
      step: stepFor(item),
      customer,
      location: {
        lat: item.input.lat,
        lng: item.input.lng,
        accuracy: item.input.gps_accuracy ?? null,
        manual: item.input.location_manual ?? false,
      },
      photoPaths: { house: item.photos.house.path, device: item.photos.device.path },
      savedAt: Date.now(),
    })
    await deleteQueuedSale(item.id)
    window.scrollTo({ top: 0, behavior: "smooth" })
    toast.success("Dipindahkan ke form. Tekan Lanjutkan pada draf, perbaiki, lalu simpan.")
  }

  return (
    <section id="antrean" aria-labelledby="antrean-title" className="flex scroll-mt-4 flex-col gap-3">
      <h2 id="antrean-title" className="text-lg font-semibold tracking-tight text-ink">
        Tersimpan di HP <span className="text-muted-foreground tabular-nums">({items.length})</span>
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const failed = item.status === "gagal"
          const canFix = failed && item.step !== "sn" && !!item.photos.house.path && !!item.photos.device.path
          const fieldMessages = Object.values(item.fieldErrors ?? {})
          return (
            <li key={item.id} className="flex flex-col gap-2 rounded-3xl border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <span
                  className={
                    failed
                      ? "flex size-9 shrink-0 items-center justify-center rounded-full bg-danger text-danger-foreground"
                      : "flex size-9 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground"
                  }
                >
                  {failed ? <TriangleAlert className="size-4" /> : <CloudOff className="size-4" />}
                </span>
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="font-medium text-ink">{item.input.customer_name}</span>
                  <span className="text-[13px] text-muted-foreground">
                    <span className="font-mono tabular-nums">{item.sn}</span> · disimpan{" "}
                    {formatDateTime(new Date(item.createdAt))}
                  </span>
                  <span className={failed ? "text-sm text-danger-foreground" : "text-sm text-muted-foreground"}>
                    {failed ? item.message : "Menunggu sinyal, dikirim otomatis."}
                  </span>
                  {fieldMessages.length > 0 ? (
                    <ul className="list-disc pl-5 text-[13px] text-danger-foreground">
                      {fieldMessages.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  ) : null}
                  {failed && item.step === "sn" ? (
                    <span className="text-[13px] text-muted-foreground">
                      Modem ini sudah tidak bisa dijual dari akun Anda. Hapus dari HP, lalu cek di menu Modem.
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <DeleteButton item={item} />
                {canFix ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={hasDraft}
                    title={hasDraft ? "Selesaikan atau buang draf yang ada dulu" : undefined}
                    onClick={() => void fix(item)}
                  >
                    <PencilLine /> Perbaiki di form
                  </Button>
                ) : null}
                {item.step !== "sn" ? (
                  <Button size="sm" onClick={() => (failed ? void retry(item) : requestSync())}>
                    <RefreshCw /> {failed ? "Kirim ulang" : "Kirim sekarang"}
                  </Button>
                ) : null}
              </div>
              {canFix && hasDraft ? (
                <p className="text-right text-[13px] text-muted-foreground">
                  Selesaikan atau buang draf yang sedang terbuka untuk memperbaiki di form.
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
