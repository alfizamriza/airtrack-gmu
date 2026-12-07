import type { Metadata } from "next"
import { SalesComingSoon } from "@/components/sales/coming-soon"

export const metadata: Metadata = { title: "Modem saya" }

export default function SalesModemPage() {
  return (
    <SalesComingSoon
      title="Modem saya"
      description="Daftar modem yang Anda pegang, transfer ke sales lain, dan ajukan retur. Dibuat di tahap berikutnya."
    />
  )
}
