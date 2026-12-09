import { ImageResponse } from "next/og"
import { BRAND_ON_PRIMARY, BRAND_PRIMARY } from "@/lib/roles"

// Ikon aplikasi (layar utama HP, manifest). Latar penuh supaya aman sebagai ikon maskable:
// huruf "M" berada di zona aman 80% tengah.
export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ]
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id) === 512 ? 512 : 192
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_PRIMARY,
        color: BRAND_ON_PRIMARY,
        fontSize: px * 0.5,
        fontWeight: 700,
      }}
    >
      M
    </div>,
    { width: px, height: px }
  )
}
