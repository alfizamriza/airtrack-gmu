import type { Metadata } from "next"
import { Suspense } from "react"
import { LinkIcon } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { formatDate } from "@/lib/format"
import { parsePerfReport, periodLabel } from "@/lib/performance"
import { BrandMark } from "@/components/brand"
import { PerformanceReport } from "@/components/report/performance-report"
import { PrintButton } from "@/components/report/print-button"
import { PrintHeader } from "@/components/report/print-header"
import { Skeleton } from "@/components/ui/skeleton"

// Link baca publik laporan performa. Dikecualikan dari proxy login (src/proxy.ts).
// Data diambil lewat performance_report_shared, yang memeriksa token, masa berlaku,
// dan status dicabut, lalu hanya mengembalikan rekap angka dan nama sales.
export const metadata: Metadata = {
  title: "Dashboard Monitoring Tim MORA",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const supabase = await createClient()
  // Jam dibaca setelah createClient() (sudah keluar dari prerender)
  const now = new Date()
  const valid = /^[0-9a-f]{64}$/.test(token)
  const { data, error } = valid
    ? await supabase.rpc("performance_report_shared", { p_token: token })
    : { data: null, error: null }
  const report = error ? null : parsePerfReport(data)

  if (!report) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-3xl border border-border bg-card p-8 text-center">
        <LinkIcon className="size-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-lg font-semibold tracking-tight text-ink">Link tidak berlaku</h1>
        <p className="text-muted-foreground">
          {error
            ? "Laporan gagal dimuat. Coba buka lagi beberapa saat lagi."
            : "Link ini salah, sudah dicabut, atau sudah kedaluwarsa. Minta link baru ke admin."}
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Dashboard Monitoring Tim MORA</h1>
          <p className="text-muted-foreground">
            Periode {periodLabel(report.period)} · {report.elapsed_days} dari {report.working_days} hari kerja
            {report.expires_at
              ? ` · link berlaku s/d ${formatDate(new Date(new Date(report.expires_at).getTime() - 1))}`
              : null}
          </p>
        </div>
        <PrintButton />
      </div>
      <PrintHeader period={report.period} generatedAt={now} />
      <PerformanceReport report={report} admin={false} />
    </>
  )
}

export default function SharedReportPage({ params }: PageProps<"/r/[token]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background print:min-h-0 print:bg-card">
      <header className="border-b border-border bg-card print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center px-4 md:px-8">
          <BrandMark />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6 md:gap-6 md:px-8 md:py-8 print:max-w-none print:gap-3 print:p-0">
        <Suspense
          fallback={
            <div className="flex flex-col gap-4">
              <Skeleton className="h-16 w-full rounded-3xl" />
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-36 rounded-3xl" />
                ))}
              </div>
              <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
          }
        >
          <SharedReport params={params} />
        </Suspense>
      </main>
    </div>
  )
}
