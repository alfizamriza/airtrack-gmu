"use client"

// Dimuat hanya di langkah lokasi lewat next/dynamic (ssr: false): Leaflet butuh window.
import "leaflet/dist/leaflet.css"
import * as React from "react"
import L from "leaflet"
import { Circle, MapContainer, Marker, TileLayer, useMap } from "react-leaflet"
import { useLiveMount } from "@/hooks/use-live-mount"

// Penanda tanpa file gambar (ikon bawaan Leaflet tidak ikut ter-bundle). Warna dari token.
const pinIcon = L.divIcon({
  className: "",
  html: '<span class="block size-7 rounded-full border-4 border-card bg-primary shadow-md"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

function FollowPoint({ lat, lng, follow }: { lat: number; lng: number; follow: boolean }) {
  const map = useMap()
  React.useEffect(() => {
    if (follow) map.setView([lat, lng], Math.max(map.getZoom(), 17), { animate: true })
  }, [lat, lng, follow, map])
  return null
}

export default function LocationMap({
  lat,
  lng,
  accuracy,
  manual,
  onMove,
}: {
  lat: number
  lng: number
  accuracy: number | null
  manual: boolean
  onMove: (lat: number, lng: number) => void
}) {
  const eventHandlers = React.useMemo(
    () => ({
      dragend(e: L.LeafletEvent) {
        const p = (e.target as L.Marker).getLatLng()
        onMove(p.lat, p.lng)
      },
    }),
    [onMove]
  )

  const live = useLiveMount()
  return (
    <div className="isolate h-64 overflow-hidden rounded-3xl border border-border">
      {live ? (
        <MapContainer center={[lat, lng]} zoom={17} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            maxZoom={19}
          />
          {!manual && accuracy != null ? (
            <Circle
              center={[lat, lng]}
              radius={accuracy}
              pathOptions={{ className: "stroke-primary fill-primary/15", weight: 1 }}
            />
          ) : null}
          <Marker position={[lat, lng]} icon={pinIcon} draggable eventHandlers={eventHandlers} />
          {/* Ikuti titik GPS baru; berhenti mengikuti setelah titik digeser manual */}
          <FollowPoint lat={lat} lng={lng} follow={!manual} />
        </MapContainer>
      ) : null}
    </div>
  )
}
