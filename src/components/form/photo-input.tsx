"use client"

import * as React from "react"
import { Camera, Loader2, RefreshCw } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { compressPhoto, formatKb } from "@/lib/photo"

export type PhotoValue = { file: File; previewUrl: string }

// Ambil foto dari kamera belakang (HP) atau pilih file (laptop), kompres ~300 KB di perangkat,
// lalu kembalikan File hasil kompres + URL pratinjau. Pemanggil yang mengunggah.
export function PhotoInput({
  id,
  label,
  hint,
  value,
  onChange,
  error,
  disabled,
}: {
  id: string
  label: string
  hint?: string
  value: PhotoValue | null
  onChange: (value: PhotoValue | null) => void
  error?: string
  disabled?: boolean
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [compressing, setCompressing] = React.useState(false)
  const [compressError, setCompressError] = React.useState<string>()

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.files?.[0]
    e.target.value = "" // pilih file yang sama lagi tetap memicu change
    if (!raw) return
    if (!raw.type.startsWith("image/")) {
      setCompressError("File harus berupa foto (JPG/PNG).")
      return
    }
    setCompressing(true)
    setCompressError(undefined)
    try {
      const file = await compressPhoto(raw)
      // URL lama dilepas saat diganti saja. Tidak dilepas saat unmount, karena nilai
      // disimpan pemanggil dan bisa tampil lagi (contoh: kembali ke langkah sebelumnya).
      if (value) URL.revokeObjectURL(value.previewUrl)
      onChange({ file, previewUrl: URL.createObjectURL(file) })
    } catch {
      setCompressError("Foto gagal diproses. Ambil ulang foto.")
    } finally {
      setCompressing(false)
    }
  }

  const shownError = error ?? compressError
  const describedBy = shownError ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-[13px] font-medium text-muted-foreground">
        {label}
      </span>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy}
        onChange={onFile}
        disabled={disabled || compressing}
        tabIndex={-1}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2">
          {/* Pratinjau blob lokal: next/image tidak dipakai untuk blob: */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.previewUrl} alt={`Pratinjau ${label.toLowerCase()}`} className="size-20 shrink-0 rounded-xl object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium text-ink">Foto siap</span>
            <span className="text-[13px] text-muted-foreground tabular-nums">{formatKb(value.file.size)}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || compressing}
            onClick={() => inputRef.current?.click()}
          >
            {compressing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Ganti
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          aria-invalid={!!shownError}
          className={cn("h-24 w-full flex-col gap-1 rounded-2xl border-dashed", shownError && "border-destructive")}
          disabled={disabled || compressing}
          onClick={() => inputRef.current?.click()}
        >
          {compressing ? <Loader2 className="animate-spin" /> : <Camera />}
          {compressing ? "Mengompres foto…" : "Ambil foto"}
        </Button>
      )}
      {shownError ? (
        <p id={`${id}-error`} className="text-[13px] text-destructive">
          {shownError}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
