import type { Metadata } from "next"
import { SalesComingSoon } from "@/components/sales/coming-soon"

export const metadata: Metadata = { title: "Jual modem" }

export default function SalesJualPage() {
  return (
    <SalesComingSoon
      title="Jual modem"
      description="Input penjualan dengan scan SN, lokasi GPS, dan foto rumah pelanggan. Dibuat di tahap berikutnya."
    />
  )
}
