import type { NextConfig } from "next"
import { PHASE_DEVELOPMENT_SERVER } from "next/constants"

const baseConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Halaman yang sudah dibuka disimpan di cache browser 5 menit: pindah menu lalu kembali
    // tidak memuat ulang data. Simpan/ubah lewat server action (revalidatePath) tetap
    // membuang cache ini, dan muat ulang halaman (F5) selalu mengambil data terbaru.
    staleTimes: { dynamic: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

// HANYA untuk `next dev`: izinkan akses lewat tunnel HTTPS cloudflared
// (uji scanner kamera dari HP, lihat docs/UJI-HP.md). Build dan produksi tidak terpengaruh.
const DEV_TUNNEL_HOSTS = ["*.trycloudflare.com"]

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return baseConfig

  return {
    ...baseConfig,
    allowedDevOrigins: DEV_TUNNEL_HOSTS,
    experimental: {
      ...baseConfig.experimental,
      serverActions: {
        allowedOrigins: DEV_TUNNEL_HOSTS,
      },
    },
  }
}
