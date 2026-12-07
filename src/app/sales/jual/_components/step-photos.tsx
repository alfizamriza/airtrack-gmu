"use client"

import { CheckCircle2, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PhotoInput, type PhotoValue } from "@/components/form/photo-input"

export type PhotoSlot = {
  preview: PhotoValue | null
  path: string | null // sudah terunggah: dipakai lagi saat kirim ulang
  uploading: boolean
  error?: string
}

export const EMPTY_SLOT: PhotoSlot = { preview: null, path: null, uploading: false }

function Slot({
  id,
  label,
  hint,
  slot,
  onPick,
  onRetry,
  disabled,
}: {
  id: string
  label: string
  hint: string
  slot: PhotoSlot
  onPick: (v: PhotoValue | null) => void
  onRetry: () => void
  disabled?: boolean
}) {
  // Draf dipulihkan: foto sudah terunggah tapi pratinjau lokal (blob) tidak ada lagi
  if (!slot.preview && slot.path) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
          <CheckCircle2 className="size-5 shrink-0 text-success-foreground" aria-hidden="true" />
          <span className="flex-1 text-sm text-ink">Foto sudah terunggah dari draf.</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => onPick(null)} disabled={disabled}>
            <RefreshCw /> Ganti
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <PhotoInput
        id={id}
        label={label}
        hint={hint}
        value={slot.preview}
        onChange={onPick}
        error={slot.error}
        disabled={disabled || slot.uploading}
      />
      {slot.preview ? (
        slot.uploading ? (
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Mengunggah…
          </span>
        ) : slot.path ? (
          <span className="flex items-center gap-2 text-[13px] text-success-foreground">
            <CheckCircle2 className="size-4" /> Terunggah
          </span>
        ) : slot.error ? (
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onRetry} disabled={disabled}>
            <RefreshCw /> Unggah ulang
          </Button>
        ) : null
      ) : null}
    </div>
  )
}

// F-21: dua foto wajib, dikompres di HP lalu langsung diunggah
export function StepPhotos({
  house,
  device,
  onPick,
  onRetry,
  disabled,
}: {
  house: PhotoSlot
  device: PhotoSlot
  onPick: (which: "house" | "device", v: PhotoValue | null) => void
  onRetry: (which: "house" | "device") => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-5">
      <Slot
        id="photo-house"
        label="Foto rumah pelanggan"
        hint="Tampak depan rumah, nomor rumah atau patokan terlihat."
        slot={house}
        onPick={(v) => onPick("house", v)}
        onRetry={() => onRetry("house")}
        disabled={disabled}
      />
      <Slot
        id="photo-device"
        label="Foto modem terpasang"
        hint="Modem menyala di tempatnya, label SN terbaca."
        slot={device}
        onPick={(v) => onPick("device", v)}
        onRetry={() => onRetry("device")}
        disabled={disabled}
      />
    </div>
  )
}
