import type { Metadata } from "next"
import Form from "next/form"
import { Suspense } from "react"
import { Search } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { todayWib } from "@/lib/format"
import { parsePerfReport, periodFromParam, periodLabel } from "@/lib/performance"
import { PageHeader } from "@/components/page-header"
import { ReportTabs } from "@/components/admin/report-tabs"
import { PerformanceReport } from "@/components/report/performance-report"
import { PrintButton } from "@/components/report/print-button"
import { PrintHeader } from "@/components/report/print-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { PeriodSettings, type SettingsSales } from "./_components/period-settings"
import { ShareLinks, type ShareLink } from "./_components/share-links"

export const metadata: Metadata = { title: "Laporan performa" }

type SearchParams = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

async function PerformaContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()
  // Jam dibaca setelah createClient() (sudah keluar dari prerender)
  const now = new Date()
  const period = periodFromParam(one(sp.periode)) ?? `${todayWib().slice(0, 7)}-01`

  const [reportRes, targetsRes, linksRes] = await Promise.all([
    supabase.rpc("performance_report", { p_period: period }),
    supabase.from("sales_targets").select("sales_id, target").eq("period", period),
    supabase
      .from("report_share_links")
      .select("token, created_at, expires_at, creator:profiles!report_share_links_created_by_fkey(full_name)")
      .eq("period", period)
      .is("revoked_at", null)
      .gt("expires_at", now.toISOString())
      .order("created_at", { ascending: false }),
  ])

  const report = reportRes.error ? null : parsePerfReport(reportRes.data)
  if (!report) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Laporan performa gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const targetBySales = new Map((targetsRes.data ?? []).map((t) => [t.sales_id, t.target]))
  const settingsSales: SettingsSales[] = report.sales
    .filter((s): s is typeof s & { sales_id: string } => s.kind === "sales" && !!s.sales_id)
    .map((s) => ({
      sales_id: s.sales_id,
      name: s.name,
      area_name: s.area_name,
      target: targetBySales.get(s.sales_id) ?? null,
    }))
  const links: ShareLink[] = (linksRes.data ?? []).map((l) => ({
    token: l.token,
    created_at: l.created_at,
    expires_at: l.expires_at,
    creator: l.creator?.full_name ?? null,
  }))

  return (
    <>
      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 md:flex-row md:items-end md:justify-between md:p-6 print:hidden">
        <Form action="/admin/laporan/performa" className="flex items-end gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="periode" className="text-[13px] font-medium text-muted-foreground">
              Periode
            </Label>
            <Input
              id="periode"
              name="periode"
              type="month"
              defaultValue={period.slice(0, 7)}
              key={period}
              className="w-44 tabular-nums"
              required
            />
          </div>
          <Button type="submit" variant="outline">
            <Search /> Tampilkan
          </Button>
        </Form>
        <div className="flex flex-wrap gap-2">
          <PeriodSettings
            key={period}
            period={period}
            workingDays={report.working_days_set ? report.working_days : null}
            defaultWorkingDays={report.working_days_default}
            sales={settingsSales}
          />
          <PrintButton variant="default" />
        </div>
      </div>

      <p className="text-sm text-muted-foreground print:hidden">
        {periodLabel(period)} · {report.working_days} hari kerja
        {report.working_days_set ? " (diatur admin)" : " (Senin–Jumat)"} · {report.elapsed_days} hari kerja sudah lewat
      </p>

      <PrintHeader period={period} generatedAt={now} />
      <PerformanceReport report={report} admin />
      <ShareLinks period={period} links={links} />
    </>
  )
}

export default function PerformaPage({ searchParams }: PageProps<"/admin/laporan/performa">) {
  return (
    <>
      <div className="flex flex-col gap-4 print:hidden">
        <PageHeader
          title="Laporan performa"
          description="Dashboard Monitoring Tim MORA: hari tercapai terhadap target harian, ACT dan AGEN per area dan per sales."
        />
        <ReportTabs active="performa" />
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 w-full rounded-3xl" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-36 rounded-3xl" />
              ))}
            </div>
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <PerformaContent searchParams={searchParams} />
      </Suspense>
    </>
  )
}
