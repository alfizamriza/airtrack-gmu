import type { Metadata } from "next"
import { SalesComingSoon } from "@/components/sales/coming-soon"

export const metadata: Metadata = { title: "Pelanggan" }

export default function SalesPelangganPage() {
  return (
    <SalesComingSoon
      title="Pelanggan"
      description="Daftar pelanggan yang Anda pasang beserta status aktifnya. Dibuat di tahap berikutnya."
    />
  )
}
