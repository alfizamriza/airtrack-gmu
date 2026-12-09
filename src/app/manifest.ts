import type { MetadataRoute } from "next"
import { THEME_COLOR } from "@/lib/roles"

// F-23: aplikasi bisa dipasang di layar utama HP. Tanpa service worker (PWA penuh ditunda):
// halaman tetap butuh sinyal untuk dibuka; penjualan tanpa sinyal disimpan lewat antrean IndexedDB.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MORA Air · Tracking Modem",
    short_name: "MORA Air",
    description: "Tracking Modem MyRepublic Air · GMU",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
