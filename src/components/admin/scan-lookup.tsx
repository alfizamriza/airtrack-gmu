"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowUpRight, ScanLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { normalizeSn } from "@/lib/imei"

// F-16: scan atau ketik SN/IMEI dari mana saja, lalu buka detail modem
export function ScanLookup({ hero = false }: { hero?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const [error, setError] = React.useState<string>()
  const keyRef = React.useRef(0)

  function onCode(raw: string) {
    const code = normalizeSn(raw)
    if (!/^[A-Za-z0-9-]{4,40}$/.test(code)) {
      feedbackError()
      setFlash({ key: ++keyRef.current, ok: false })
      setError("Kode tidak terbaca sebagai SN atau IMEI. Scan ulang atau ketik manual.")
      return
    }
    feedbackSuccess()
    setFlash({ key: ++keyRef.current, ok: true })
    setOpen(false)
    router.push(`/admin/modem/${encodeURIComponent(code)}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(o) => {
        if (!o) setError(undefined)
      }}
    >
      {hero ? (
        // Aksi utama kartu sambutan: full-width di HP (DESIGN.md 5. Tombol)
        <DialogTrigger render={<Button className="h-12 w-full sm:h-11 sm:w-auto" />}>
          <ScanLine /> Scan modem <ArrowUpRight data-icon="inline-end" />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant="outline" />}>
          <ScanLine />
          <span className="hidden sm:inline">Scan modem</span>
          <span className="sr-only sm:hidden">Scan modem</span>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cari modem</DialogTitle>
          <DialogDescription>Scan barcode SN atau IMEI, atau ketik lalu tekan Enter.</DialogDescription>
        </DialogHeader>
        <SnScanner
          label="SN atau IMEI"
          expect="any"
          placeholder="Contoh: 323961966677"
          submitLabel="Buka"
          onSubmit={onCode}
          flash={flash}
          error={error}
        />
      </DialogContent>
    </Dialog>
  )
}
