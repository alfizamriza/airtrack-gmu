"use client"

import * as React from "react"
import Link from "next/link"
import { CloudOff, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { sellDevice } from "@/app/sales/jual/actions"
import { isNetworkError, uploadFieldPhoto } from "@/lib/photo"
import {
  SYNC_REQUEST_EVENT,
  listQueuedSales,
  putQueuedSale,
  deleteQueuedSale,
  useQueuedSales,
  type QueuedSale,
} from "@/lib/offline-sales"

const RETRY_MS = 30_000

// Kirim satu penjualan dari antrean. Kembali false kalau berhenti karena tidak ada sinyal.
async function sendOne(item: QueuedSale): Promise<boolean> {
  let current = item
  // 1. Foto yang belum terunggah
  for (const which of ["house", "device"] as const) {
    const p = current.photos[which]
    if (p.path || !p.blob) continue
    try {
      const file = new File([p.blob], "foto.jpg", { type: "image/jpeg" })
      const path = await uploadFieldPhoto(file, current.userId, which === "house" ? "rumah" : "modem")
      current = { ...current, photos: { ...current.photos, [which]: { path, blob: null } } }
      await putQueuedSale(current)
    } catch (e) {
      if (isNetworkError(e)) return false
      await putQueuedSale({ ...current, status: "gagal", step: "photo", message: "Foto gagal diunggah." })
      return true
    }
  }
  const house = current.photos.house.path
  const device = current.photos.device.path
  if (!house || !device) {
    await putQueuedSale({ ...current, status: "gagal", step: "photo", message: "Foto tidak lengkap." })
    return true
  }

  // 2. Simpan penjualan (sellDevice idempoten untuk kiriman ulang yang sudah tersimpan)
  let r: Awaited<ReturnType<typeof sellDevice>>
  try {
    r = await sellDevice({ ...current.input, photo_house_path: house, photo_device_path: device })
  } catch (e) {
    if (isNetworkError(e)) return false
    throw e
  }
  if (r.ok) {
    await deleteQueuedSale(current.id)
    toast.success(`Penjualan modem ${current.sn} untuk ${current.input.customer_name} terkirim.`)
    return true
  }
  const fieldErrors: Record<string, string> = {}
  for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v?.[0]) fieldErrors[k] = v[0]
  await putQueuedSale({
    ...current,
    status: "gagal",
    step: r.step ?? "other",
    message: r.message ?? "Penjualan ditolak server.",
    fieldErrors,
  })
  toast.error(`Penjualan modem ${current.sn} gagal dikirim. Buka menu Jual untuk menindaklanjuti.`)
  return true
}

async function syncAll(userId: string) {
  if (!navigator.onLine) return
  const items = (await listQueuedSales(userId)).filter((i) => i.status === "menunggu")
  for (const item of items) {
    if (!navigator.onLine) return
    const goOn = await sendOne(item)
    if (!goOn) return
  }
}

// Sinkron antrean offline di semua halaman sales + banner jumlah antrean.
// Dipasang di layout sales (di dalam <Suspense>, butuh id user).
export function OfflineSync({ userId }: { userId: string }) {
  const items = useQueuedSales(userId)
  const running = React.useRef(false)
  const pending = items.filter((i) => i.status === "menunggu").length
  const failed = items.length - pending

  const run = React.useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      // Satu tab saja yang mengirim (kalau browser mendukung Web Locks)
      if (navigator.locks)
        await navigator.locks.request("mora-offline-sync", { ifAvailable: true }, async (lock) => {
          if (lock) await syncAll(userId)
        })
      else await syncAll(userId)
    } catch {
      // Dicoba lagi pada pemicu berikutnya
    } finally {
      running.current = false
    }
  }, [userId])

  React.useEffect(() => {
    void run()
    const onTrigger = () => void run()
    window.addEventListener("online", onTrigger)
    window.addEventListener(SYNC_REQUEST_EVENT, onTrigger)
    return () => {
      window.removeEventListener("online", onTrigger)
      window.removeEventListener(SYNC_REQUEST_EVENT, onTrigger)
    }
  }, [run])

  // Selama masih ada antrean, coba lagi berkala (event "online" tidak selalu muncul di HP)
  React.useEffect(() => {
    if (pending === 0) return
    const t = window.setInterval(() => void run(), RETRY_MS)
    return () => window.clearInterval(t)
  }, [pending, run])

  if (items.length === 0) return null
  return (
    <Link
      href="/sales/jual#antrean"
      className="mx-4 mt-3 flex items-center gap-2 rounded-2xl border border-border bg-warning px-4 py-2.5 text-sm font-medium text-warning-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      {failed > 0 ? <TriangleAlert className="size-4 shrink-0" /> : <CloudOff className="size-4 shrink-0" />}
      <span>
        {pending > 0 ? `${pending} penjualan menunggu sinyal` : null}
        {pending > 0 && failed > 0 ? " · " : null}
        {failed > 0 ? `${failed} gagal dikirim, perlu dicek` : null}
      </span>
    </Link>
  )
}
