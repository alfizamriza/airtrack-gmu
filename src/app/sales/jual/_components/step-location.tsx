"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { Crosshair, Loader2, LocateFixed, MapPinned, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { Location } from "./draft"

// Peta hanya dimuat di langkah ini, supaya halaman jual tetap ringan
const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-64 rounded-3xl" />,
})

type GpsError = "denied" | "unavailable" | "insecure" | null

// F-20: ambil GPS otomatis + akurasi. Lebih dari batas: tunggu / ambil ulang / geser titik di peta.
export function StepLocation({
  value,
  onChange,
  maxAccuracy,
}: {
  value: Location | null
  onChange: (v: Location) => void
  maxAccuracy: number
}) {
  const [watching, setWatching] = React.useState(true)
  const [gpsError, setGpsError] = React.useState<GpsError>(null)
  const [attempt, setAttempt] = React.useState(0)
  const latest = React.useRef(value)
  const onChangeRef = React.useRef(onChange)
  React.useEffect(() => {
    latest.current = value
    onChangeRef.current = onChange
  })

  React.useEffect(() => {
    if (!watching) return
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      // Dijadwalkan, bukan setState sinkron di body effect
      queueMicrotask(() => setGpsError("insecure"))
      return
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null)
        const cur = latest.current
        // Titik yang sudah digeser manual tidak ditimpa GPS
        if (cur?.manual) return
        const acc = pos.coords.accuracy
        // Simpan bacaan terbaik (akurasi terkecil). Bacaan pertama, dan bacaan pertama
        // setelah Ambil ulang (accuracy dikosongkan), selalu dipakai.
        if (!cur || cur.accuracy == null || acc <= cur.accuracy) {
          onChangeRef.current({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: acc, manual: false })
        }
      },
      (err) => setGpsError(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
    )
    // Berhenti setelah 90 detik supaya baterai tidak terkuras; bisa diulang
    const stop = window.setTimeout(() => setWatching(false), 90000)
    return () => {
      navigator.geolocation.clearWatch(id)
      window.clearTimeout(stop)
    }
    // attempt: Ambil ulang memulai watch baru walau watching sudah true
  }, [watching, attempt])

  const onMove = React.useCallback((lat: number, lng: number) => {
    const cur = latest.current
    onChangeRef.current({ lat, lng, accuracy: cur?.accuracy ?? null, manual: true })
  }, [])

  function retry() {
    // Ambil ulang dari GPS: lepaskan titik manual dan bacaan lama
    if (latest.current) onChange({ ...latest.current, manual: false, accuracy: null })
    setGpsError(null)
    setAttempt((n) => n + 1)
    setWatching(true)
  }

  const good = !!value && (value.manual || (value.accuracy != null && value.accuracy <= maxAccuracy))

  return (
    <div className="flex flex-col gap-4">
      {value ? (
        <LocationMap
          lat={value.lat}
          lng={value.lng}
          accuracy={value.accuracy}
          manual={value.manual}
          onMove={onMove}
        />
      ) : (
        <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-3xl border border-border bg-card p-5 text-center">
          {gpsError ? (
            <TriangleAlert className="size-8 text-warning-foreground" aria-hidden="true" />
          ) : (
            <Loader2 className="size-8 animate-spin text-primary-strong" aria-hidden="true" />
          )}
          <p className="text-sm text-muted-foreground">
            {gpsError ? "Lokasi belum didapat." : "Mencari lokasi… Berdiri di luar rumah agar GPS lebih cepat."}
          </p>
        </div>
      )}

      {gpsError === "denied" ? (
        <p role="alert" className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
          Izin lokasi ditolak. Buka pengaturan situs di Chrome, izinkan Lokasi, lalu tekan Ambil ulang.
        </p>
      ) : gpsError === "insecure" ? (
        <p role="alert" className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
          GPS butuh koneksi HTTPS. Buka aplikasi lewat alamat https://.
        </p>
      ) : gpsError === "unavailable" && !value ? (
        <p role="alert" className="rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
          GPS belum mendapat sinyal. Nyalakan Lokasi (GPS) di HP, pindah ke tempat terbuka, lalu Ambil ulang.
        </p>
      ) : null}

      {value ? (
        <div
          role="status"
          className={
            good
              ? "flex items-start gap-3 rounded-2xl bg-success px-4 py-3 text-success-foreground"
              : "flex items-start gap-3 rounded-2xl bg-warning px-4 py-3 text-warning-foreground"
          }
        >
          {value.manual ? (
            <MapPinned className="mt-0.5 size-5 shrink-0" />
          ) : good ? (
            <LocateFixed className="mt-0.5 size-5 shrink-0" />
          ) : (
            <Crosshair className="mt-0.5 size-5 shrink-0" />
          )}
          <span className="text-sm">
            {value.manual
              ? "Titik digeser manual di peta. Pastikan penanda tepat di rumah pelanggan."
              : value.accuracy == null
                ? "Mengambil ulang lokasi…"
                : good
                  ? `Akurasi ±${Math.round(value.accuracy)} m. Lokasi siap dipakai.`
                  : `Akurasi ±${Math.round(value.accuracy)} m, lebih dari batas ${maxAccuracy} m. Tunggu sebentar, Ambil ulang, atau geser penanda ke rumah pelanggan.`}
          </span>
        </div>
      ) : null}

      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={retry}>
          {watching && !value?.manual ? <Loader2 className="animate-spin" /> : <Crosshair />}
          Ambil ulang
        </Button>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Tahan dan geser penanda kalau titik GPS meleset. Lokasi yang digeser tercatat sebagai manual.
      </p>
    </div>
  )
}

export function isLocationReady(value: Location | null, maxAccuracy: number): boolean {
  return !!value && (value.manual || (value.accuracy != null && value.accuracy <= maxAccuracy))
}
