import { ImageResponse } from "next/og"
import { BRAND_ON_PRIMARY, BRAND_PRIMARY } from "@/lib/roles"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

// Ikon layar utama iPhone/iPad
export default function AppleIcon() {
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
        fontSize: 90,
        fontWeight: 700,
      }}
    >
      M
    </div>,
    size
  )
}
