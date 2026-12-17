"use client"

import * as React from "react"
import { Camera, CameraOff, CornerDownLeft, Flashlight, FlashlightOff, Loader2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { unlockAudio } from "@/lib/feedback"

export type ScanFlash = { key: number; ok: boolean } | null

// BarcodeDetector bawaan browser (Chrome Android). Belum ada di tipe DOM TypeScript.
type DetectedBarcode = { rawValue: string; boundingBox: DOMRectReadOnly }
type BarcodeDetectorLike = { detect: (source: HTMLCanvasElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorCtor = {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats: () => Promise<string[]>
}

// Satu pembaca: menerima potongan gambar, mengembalikan semua teks barcode yang terbaca
// (urut dari yang paling dekat ke tengah bingkai)
type Decode = (canvas: HTMLCanvasElement) => Promise<string[]>

// Jenis kode yang diterima dari kamera. Input manual dan scanner USB tidak disaring.
export type ScanExpect = "sn" | "imei" | "any"

const IMEI_SHAPE = /^\d{15}$/

// Label dus memuat barcode IMEI dan SN berdekatan: kode yang jelas salah jenis diabaikan.
// SN tidak disaring "harus ada huruf" karena ada SN modem yang seluruhnya angka (12 digit).
function rejectReason(code: string, expect: ScanExpect): string | null {
  if (expect === "sn" && IMEI_SHAPE.test(code)) return "Terbaca IMEI, geser ke barcode S/N"
  if (expect === "imei" && !IMEI_SHAPE.test(code)) return "Terbaca SN, geser ke barcode IMEI"
  return null
}

type TrackCaps = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } }
const ZOOM_STEPS = [1, 1.5, 2]

// Jeda antar-percobaan baca (ms). Pembacaan berurutan, jadi HP lambat tidak menumpuk antrean.
const DETECT_INTERVAL_MS = 40
// Lebar maksimal potongan gambar yang dibaca (px). Potongan berbentuk pita pipih, jadi tetap ringan.
const MAX_CROP_WIDTH = 1920

async function nativeDecoder(): Promise<Decode | null> {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const supported = await Ctor.getSupportedFormats()
    if (!supported.includes("code_128")) return null
    const detector = new Ctor({ formats: ["code_128", "qr_code"].filter((f) => supported.includes(f)) })
    return async (canvas) => {
      const codes = await detector.detect(canvas)
      if (codes.length === 0) return []
      const cx = canvas.width / 2
      const cy = canvas.height / 2
      const dist = (b: DetectedBarcode) =>
        Math.hypot(b.boundingBox.x + b.boundingBox.width / 2 - cx, b.boundingBox.y + b.boundingBox.height / 2 - cy)
      return [...codes].sort((a, b) => dist(a) - dist(b)).flatMap((c) => (c.rawValue ? [c.rawValue] : []))
    }
  } catch {
    return null
  }
}

async function zxingDecoder(): Promise<Decode> {
  const [{ Html5QrcodeSupportedFormats }, { ZXingHtml5QrcodeDecoder }] = await Promise.all([
    import("html5-qrcode"),
    import("html5-qrcode/esm/zxing-html5-qrcode-decoder"),
  ])
  const quiet = { log() {}, warn() {}, logError() {}, logErrors() {} }
  const decoder = new ZXingHtml5QrcodeDecoder(
    [Html5QrcodeSupportedFormats.CODE_128, Html5QrcodeSupportedFormats.QR_CODE],
    false,
    quiet
  )
  return async (canvas) => {
    try {
      const text = (await decoder.decodeAsync(canvas)).text
      return text ? [text] : []
    } catch {
      // ZXing melempar error kalau frame tidak berisi barcode
      return []
    }
  }
}

// Area video asli (piksel kamera) yang tampil di dalam bingkai bidik pipih, ditambah sedikit
// kelonggaran. Barcode di baris atas/bawah tidak ikut terbaca.
function aimCrop(video: HTMLVideoElement, aim: HTMLElement) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return null
  const r = video.getBoundingClientRect()
  if (!r.width || !r.height) return null
  // Video ditampilkan object-cover
  const scale = Math.max(r.width / vw, r.height / vh)
  const offX = (r.width - vw * scale) / 2
  const offY = (r.height - vh * scale) / 2
  const a = aim.getBoundingClientRect()
  const pad = a.height * 0.2
  const padX = a.width * 0.08
  const sx = Math.max(0, (a.left - padX - r.left - offX) / scale)
  const sw = Math.min(vw - sx, (a.width + padX * 2) / scale)
  const sy = Math.max(0, (a.top - pad - r.top - offY) / scale)
  const sh = Math.min(vh - sy, (a.height + pad * 2) / scale)
  if (sw < 10 || sh < 10) return null
  return { sx, sy, sw, sh }
}

// Komponen scan yang dipakai ulang (F-06, F-16):
// - kamera HP: potongan area bingkai dibaca di resolusi asli kamera, bergantian oleh
//   BarcodeDetector bawaan browser (kalau ada) dan ZXing (Code128 dan QR).
//   Jangan pakai pemindai bawaan html5-qrcode: ia mengecilkan gambar ke ukuran kotak di layar,
//   sehingga barcode SN alfanumerik yang panjang dan padat sulit terbaca.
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
  expect = "sn",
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
  // Jenis kode yang diterima dari kamera (bawaan: SN, barcode IMEI diabaikan)
  expect?: ScanExpect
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
  // Pesan singkat di atas video (contoh: barcode IMEI terbaca saat menunggu SN)
  const [cameraHint, setCameraHint] = React.useState<string>()
  // Senter dan zoom, hanya tampil kalau kamera mendukung
  const trackRef = React.useRef<MediaStreamTrack | null>(null)
  const [torchSupported, setTorchSupported] = React.useState(false)
  const [torchOn, setTorchOn] = React.useState(false)
  const [zoomSteps, setZoomSteps] = React.useState<number[]>([])
  const [zoom, setZoom] = React.useState(1)

  // Callback terbaru tanpa me-restart kamera
  const onSubmitRef = React.useRef(onSubmit)
  const lockedRef = React.useRef(disabled || busy)
  const expectRef = React.useRef(expect)
  React.useEffect(() => {
    onSubmitRef.current = onSubmit
    lockedRef.current = disabled || busy
    expectRef.current = expect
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
    let stream: MediaStream | null = null
    let video: HTMLVideoElement | null = null
    let cancelled = false
    let last = { text: "", at: 0 }
    let hintTimer: ReturnType<typeof setTimeout> | undefined

    function showHint(text: string) {
      setCameraHint(text)
      clearTimeout(hintTimer)
      hintTimer = setTimeout(() => setCameraHint(undefined), 2000)
    }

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

    async function start() {
      setCameraError(undefined)
      setCameraState("starting")
      const region = document.getElementById(regionId)
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !region) {
        setCameraError(
          "Kamera butuh koneksi HTTPS. Buka aplikasi lewat alamat https://, atau pakai input manual."
        )
        setCameraState("idle")
        setCameraOn(false)
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          // Bawaan browser (640x480) terlalu kasar untuk barcode SN. Pakai "ideal", bukan "min":
          // HP yang tidak sanggup 1920x1080 tetap dapat resolusi tertinggi yang ada, tanpa error.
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

      const track = stream.getVideoTracks()[0]
      if (track) {
        trackRef.current = track
        const caps = (track.getCapabilities?.() ?? {}) as TrackCaps
        setTorchSupported(!!caps.torch)
        const z = caps.zoom
        const steps = z ? ZOOM_STEPS.filter((s) => s >= z.min && s <= z.max) : []
        setZoomSteps(steps.length > 1 ? steps : [])
      }

      const decoders: Decode[] = []
      const native = await nativeDecoder()
      if (native) decoders.push(native)
      try {
        decoders.push(await zxingDecoder())
      } catch {
        // ZXing gagal dimuat: tetap pakai BarcodeDetector saja
      }
      if (cancelled) return
      if (decoders.length === 0) {
        setCameraError("Pembaca barcode gagal dimuat. Muat ulang halaman, atau pakai input manual.")
        return
      }

      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      if (!ctx) return
      let turn = 0

      while (!cancelled) {
        const v = video
        const aim = aimRef.current
        const crop = v && aim && v.readyState >= 2 ? aimCrop(v, aim) : null
        if (v && crop) {
          const k = Math.min(1, MAX_CROP_WIDTH / crop.sw)
          const w = Math.round(crop.sw * k)
          const h = Math.round(crop.sh * k)
          if (canvas.width !== w) canvas.width = w
          if (canvas.height !== h) canvas.height = h
          ctx.drawImage(v, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h)
          // Bergantian antar-pembaca: tiap pembaca kuat di kondisi yang berbeda
          const decode = decoders[turn % decoders.length]
          turn++
          try {
            const codes = (await decode(canvas)).map((c) => c.trim()).filter(Boolean)
            const good = codes.find((c) => !rejectReason(c, expectRef.current))
            if (cancelled) break
            if (good) handleCode(good)
            else if (codes[0]) showHint(rejectReason(codes[0], expectRef.current) ?? "")
          } catch {
            // Frame gagal dibaca: lanjut ke frame berikutnya
          }
        }
        await new Promise((r) => setTimeout(r, DETECT_INTERVAL_MS))
      }
    }

    void start()

    return () => {
      cancelled = true
      clearTimeout(hintTimer)
      setCameraState("idle")
      setCameraHint(undefined)
      trackRef.current = null
      setTorchSupported(false)
      setTorchOn(false)
      setZoomSteps([])
      setZoom(1)
      stream?.getTracks().forEach((t) => t.stop())
      if (video) {
        video.srcObject = null
        video.remove()
      }
    }
  }, [cameraLive, regionId])

  async function toggleTorch() {
    const track = trackRef.current
    if (!track) return
    const next = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      setTorchOn(next)
    } catch {
      setTorchSupported(false)
    }
  }

  async function applyZoom(value: number) {
    const track = trackRef.current
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] })
      setZoom(value)
    } catch {
      setZoomSteps([])
    }
  }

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
          {/* Bingkai bidik teal, pipih: satu baris barcode. Area di luar bingkai digelapkan. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              ref={aimRef}
              className="relative h-16 w-[86%] max-w-[420px] rounded-xl outline-[100vmax] outline-ink/55 outline-solid"
            >
              <span className="absolute top-0 left-0 size-5 rounded-tl-xl border-t-4 border-l-4 border-primary" />
              <span className="absolute top-0 right-0 size-5 rounded-tr-xl border-t-4 border-r-4 border-primary" />
              <span className="absolute bottom-0 left-0 size-5 rounded-bl-xl border-b-4 border-l-4 border-primary" />
              <span className="absolute right-0 bottom-0 size-5 rounded-br-xl border-r-4 border-b-4 border-primary" />
            </div>
          </div>
          {cameraHint ? (
            <p
              role="status"
              className="absolute inset-x-3 top-3 mx-auto w-fit rounded-full bg-warning px-3 py-1.5 text-[13px] font-medium text-warning-foreground"
            >
              {cameraHint}
            </p>
          ) : null}
          {cameraState === "running" && (torchSupported || zoomSteps.length > 0) ? (
            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
              {torchSupported ? (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  aria-pressed={torchOn}
                  aria-label={torchOn ? "Matikan senter" : "Nyalakan senter"}
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                    torchOn ? "bg-primary text-primary-foreground" : "bg-ink/60 text-primary-foreground"
                  )}
                >
                  {torchOn ? <Flashlight className="size-5" /> : <FlashlightOff className="size-5" />}
                </button>
              ) : (
                <span />
              )}
              {zoomSteps.length > 0 ? (
                <div role="group" aria-label="Zoom kamera" className="flex gap-1 rounded-full bg-ink/60 p-1">
                  {zoomSteps.map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => void applyZoom(z)}
                      aria-pressed={zoom === z}
                      className={cn(
                        "h-8 min-w-11 rounded-full px-2 text-[13px] font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        zoom === z ? "bg-primary text-primary-foreground" : "text-primary-foreground"
                      )}
                    >
                      {String(z).replace(".", ",")}x
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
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
