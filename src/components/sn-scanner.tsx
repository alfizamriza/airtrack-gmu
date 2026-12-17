"use client"

import * as React from "react"
import { Camera, CameraOff, CornerDownLeft, Loader2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { unlockAudio } from "@/lib/feedback"

export type ScanFlash = { key: number; ok: boolean } | null

type Html5QrcodeInstance = import("html5-qrcode").Html5Qrcode

// BarcodeDetector bawaan browser (Chrome Android). Belum ada di tipe DOM TypeScript.
type DetectedBarcode = { rawValue: string; boundingBox: DOMRectReadOnly }
type BarcodeDetectorLike = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorCtor = {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats: () => Promise<string[]>
}

// Jeda antar-deteksi (ms). Deteksi berjalan berurutan, jadi HP lambat tidak menumpuk antrean.
const DETECT_INTERVAL_MS = 60

async function nativeDetector(): Promise<BarcodeDetectorLike | null> {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const supported = await Ctor.getSupportedFormats()
    if (!supported.includes("code_128")) return null
    const formats = ["code_128", "qr_code"].filter((f) => supported.includes(f))
    return new Ctor({ formats })
  } catch {
    return null
  }
}

// Titik tengah barcode (koordinat video asli) harus jatuh di dalam bingkai bidik di layar,
// supaya barcode IMEI di sebelah label SN tidak ikut terbaca.
function insideAim(box: DOMRectReadOnly, video: HTMLVideoElement, aim: HTMLElement) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return false
  const r = video.getBoundingClientRect()
  // Video ditampilkan object-cover
  const scale = Math.max(r.width / vw, r.height / vh)
  const offX = (r.width - vw * scale) / 2
  const offY = (r.height - vh * scale) / 2
  const cx = r.left + offX + (box.x + box.width / 2) * scale
  const cy = r.top + offY + (box.y + box.height / 2) * scale
  const a = aim.getBoundingClientRect()
  return cx >= a.left && cx <= a.right && cy >= a.top && cy <= a.bottom
}

// Komponen scan yang dipakai ulang (F-06, F-16):
// - kamera HP: BarcodeDetector bawaan browser membaca video resolusi penuh (Code128 dan QR);
//   browser tanpa BarcodeDetector memakai html5-qrcode
//   (html5-qrcode mengecilkan gambar ke ukuran kotak di layar, sehingga barcode SN
//   yang panjang dan padat sulit terbaca)
// - input manual
// - scanner USB: bertingkah seperti keyboard, mengetik kode lalu Enter
export function SnScanner({
  label,
  hint,
  placeholder,
  onSubmit,
  disabled = false,
  busy = false,
  flash = null,
  error,
  allowEmpty = false,
  submitLabel = "Simpan",
  inputMode = "text",
  autoFocus = true,
  onValueChange,
}: {
  label: string
  hint?: string
  placeholder?: string
  onSubmit: (code: string) => void
  disabled?: boolean
  busy?: boolean
  flash?: ScanFlash
  error?: string
  // Boleh Enter dengan isian kosong (contoh: lewati IMEI)
  allowEmpty?: boolean
  submitLabel?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  autoFocus?: boolean
  // Isian yang sedang diketik (belum menekan tombol). Dipakai form yang punya tombol simpan sendiri.
  onValueChange?: (value: string) => void
}) {
  const reactId = React.useId()
  const regionId = `cam-${reactId.replace(/[^a-zA-Z0-9]/g, "")}`
  const inputId = `in-${regionId}`
  const inputRef = React.useRef<HTMLInputElement>(null)
  const aimRef = React.useRef<HTMLDivElement>(null)
  const [value, setValue] = React.useState("")
  const [cameraOn, setCameraOn] = React.useState(false)
  const [cameraState, setCameraState] = React.useState<"idle" | "starting" | "running">("idle")
  // Kamera hanya hidup saat scanner aktif: scanner di tab tersembunyi / form terkunci
  // memberi disabled, supaya barcode tidak masuk ke panel yang salah.
  const cameraLive = cameraOn && !disabled
  const [cameraError, setCameraError] = React.useState<string>()

  // Callback terbaru tanpa me-restart kamera
  const onSubmitRef = React.useRef(onSubmit)
  const lockedRef = React.useRef(disabled || busy)
  React.useEffect(() => {
    onSubmitRef.current = onSubmit
    lockedRef.current = disabled || busy
  })

  // Setelah label berganti (SN -> IMEI) atau selesai memproses, fokus lagi ke input
  React.useEffect(() => {
    if (autoFocus && !disabled) inputRef.current?.focus()
  }, [label, autoFocus, disabled])

  React.useEffect(() => {
    if (!busy && autoFocus && !disabled) inputRef.current?.focus()
  }, [busy, autoFocus, disabled])

  React.useEffect(() => {
    if (!cameraLive) return
    let scanner: Html5QrcodeInstance | null = null
    let stream: MediaStream | null = null
    let video: HTMLVideoElement | null = null
    let cancelled = false
    let last = { text: "", at: 0 }

    function handleCode(text: string) {
      const now = Date.now()
      // Abaikan kode sama yang terbaca berulang dalam 2,5 detik
      if (text === last.text && now - last.at < 2500) return
      if (lockedRef.current) return
      last = { text, at: now }
      onSubmitRef.current(text.trim())
    }

    function showCameraError(err: unknown) {
      const name = err instanceof Error ? err.name : String(err)
      setCameraError(
        /NotAllowed|Permission/i.test(name)
          ? "Izin kamera ditolak. Izinkan kamera di pengaturan situs browser, lalu coba lagi."
          : /NotFound|Overconstrained/i.test(name)
            ? "Kamera tidak ditemukan di perangkat ini. Pakai input manual."
            : "Kamera gagal dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi."
      )
      setCameraState("idle")
      setCameraOn(false)
    }

    // Jalur utama: video resolusi tinggi + BarcodeDetector langsung pada frame asli
    async function startNative(detector: BarcodeDetectorLike) {
      const region = document.getElementById(regionId)
      if (!region) return
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      } catch (err) {
        if (!cancelled) showCameraError(err)
        return
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const track = stream.getVideoTracks()[0]
      // Fokus otomatis terus-menerus kalau kamera mendukung (tidak semua HP)
      track
        ?.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] })
        .catch(() => {})

      video = document.createElement("video")
      video.muted = true
      video.playsInline = true
      video.setAttribute("playsinline", "")
      video.srcObject = stream
      region.appendChild(video)
      try {
        await video.play()
      } catch (err) {
        if (!cancelled) showCameraError(err)
        return
      }
      if (cancelled) return
      setCameraState("running")

      while (!cancelled) {
        const v = video
        const aim = aimRef.current
        if (v && aim && v.readyState >= 2) {
          try {
            const codes = await detector.detect(v)
            const hit = codes.find((c) => c.rawValue && insideAim(c.boundingBox, v, aim))
            if (hit && !cancelled) handleCode(hit.rawValue)
          } catch {
            // Frame gagal dibaca: lanjut ke frame berikutnya
          }
        }
        await new Promise((r) => setTimeout(r, DETECT_INTERVAL_MS))
      }
    }

    async function start() {
      setCameraError(undefined)
      setCameraState("starting")
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Kamera butuh koneksi HTTPS. Buka aplikasi lewat alamat https://, atau pakai input manual."
        )
        setCameraState("idle")
        setCameraOn(false)
        return
      }
      const detector = await nativeDetector()
      if (cancelled) return
      if (detector) {
        await startNative(detector)
        return
      }
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode")
      if (cancelled) return
      scanner = new Html5Qrcode(regionId, {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
        // BarcodeDetector bawaan Chrome Android lebih cepat dan akurat untuk barcode 1D
        useBarCodeDetectorIfSupported: true,
      })
      try {
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: (w, h) => ({
              width: Math.floor(Math.min(w * 0.85, 420)),
              height: Math.floor(Math.min(h * 0.45, 180)),
            }),
          },
          handleCode,
          () => {
            // Frame tanpa barcode: abaikan
          }
        )
        if (cancelled) {
          await scanner.stop().catch(() => {})
          return
        }
        setCameraState("running")
      } catch (err) {
        showCameraError(err)
      }
    }

    void start()

    return () => {
      cancelled = true
      setCameraState("idle")
      stream?.getTracks().forEach((t) => t.stop())
      if (video) {
        video.srcObject = null
        video.remove()
      }
      if (scanner) {
        const s = scanner
        if (s.isScanning) {
          s.stop()
            .then(() => s.clear())
            .catch(() => {})
        } else {
          try {
            s.clear()
          } catch {
            // sudah bersih
          }
        }
      }
    }
  }, [cameraLive, regionId])

  function submitManual() {
    const code = value.trim()
    if (!code && !allowEmpty) {
      inputRef.current?.focus()
      return
    }
    // Kosongkan untuk scan berikutnya (scanner USB langsung mengetik kode baru)
    setValue("")
    onValueChange?.("")
    onSubmit(code)
  }

  const locked = disabled || busy

  return (
    <div className="relative flex flex-col gap-4">
      {/* Kilat hijau/merah pada bingkai (DESIGN.md 5. Scanner SN) */}
      {flash ? (
        <div
          key={flash.key}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -inset-2 z-10 rounded-3xl motion-safe:animate-[scan-flash_500ms_ease-out_forwards]",
            flash.ok ? "text-success-foreground" : "text-danger-foreground"
          )}
        />
      ) : null}

      {cameraLive ? (
        <div className="relative overflow-hidden rounded-3xl bg-ink">
          <div id={regionId} className="aspect-[4/3] w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
          {/* Bingkai bidik teal */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div ref={aimRef} className="relative h-[40%] w-[82%] max-w-[420px]">
              <span className="absolute top-0 left-0 size-7 rounded-tl-2xl border-t-4 border-l-4 border-primary" />
              <span className="absolute top-0 right-0 size-7 rounded-tr-2xl border-t-4 border-r-4 border-primary" />
              <span className="absolute bottom-0 left-0 size-7 rounded-bl-2xl border-b-4 border-l-4 border-primary" />
              <span className="absolute right-0 bottom-0 size-7 rounded-br-2xl border-r-4 border-b-4 border-primary" />
            </div>
          </div>
          {cameraState === "starting" ? (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-primary-foreground">
              <Loader2 className="size-5 animate-spin" /> Membuka kamera…
            </div>
          ) : null}
        </div>
      ) : null}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submitManual()
        }}
        className="flex flex-col gap-2"
      >
        <Label htmlFor={inputId} className="text-[13px] font-medium text-muted-foreground">
          {label}
        </Label>
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            id={inputId}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              onValueChange?.(e.target.value)
            }}
            placeholder={placeholder}
            inputMode={inputMode}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            disabled={disabled}
            readOnly={busy}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
            className="h-12 flex-1 font-mono text-lg tabular-nums md:h-11 md:text-base"
          />
          <Button type="submit" disabled={locked} className="h-12 shrink-0 md:h-11" aria-label={submitLabel}>
            {busy ? <Loader2 className="animate-spin" /> : <CornerDownLeft />}
            <span className="hidden sm:inline">{submitLabel}</span>
          </Button>
        </div>
        {error ? (
          <p id={`${inputId}-error`} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-[13px] text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </form>

      <Button
        type="button"
        variant={cameraLive ? "outline" : "secondary"}
        disabled={disabled}
        onClick={() => {
          unlockAudio()
          setCameraOn((v) => !v)
        }}
        className="h-12 w-full md:h-11"
      >
        {cameraLive ? <CameraOff /> : <Camera />}
        {cameraLive ? "Matikan kamera" : "Scan pakai kamera"}
      </Button>
      {cameraError ? (
        <p role="alert" className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
          {cameraError}
        </p>
      ) : null}
    </div>
  )
}
