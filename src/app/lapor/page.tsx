import type { Metadata } from "next"
import { BrandMark } from "@/components/brand"
import { CustomerReport } from "./_components/customer-report"

// Halaman publik: pelanggan GMU melaporkan keluhan sendiri. Dikecualikan dari proxy login
// (src/proxy.ts). Pengecekan SN dan pembuatan tiket berjalan di server action (src/app/lapor/actions.ts).
export const metadata: Metadata = {
  title: "Lapor keluhan",
  description: "Laporkan gangguan MyRepublic Air ke tim Global Mandiri USK.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default function CustomerReportPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 w-full max-w-xl items-center px-4">
          <BrandMark />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Lapor keluhan</h1>
          <p className="text-sm text-muted-foreground">
            Untuk pelanggan MyRepublic Air yang dipasang oleh Global Mandiri USK.
          </p>
        </div>
        <CustomerReport />
      </main>
    </div>
  )
}
