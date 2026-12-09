import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatDateTime, formatNumber } from "@/lib/format"
import { RECON_TYPE_HINT, RECON_TYPE_LABEL, RECON_TYPES, isReconType, type ReconType } from "@/lib/recon"
import { OWNERSHIP_LABEL, SALE_STATUS_LABEL } from "@/lib/sale"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DailyCheckButton } from "./_components/daily-check-button"
import { ResolveDialog } from "./_components/resolve-dialog"

export const metadata: Metadata = { title: "Rekonsiliasi" }

const PAGE_SIZE = 20

type SearchParams = Record<string, string | string[] | undefined>
type Filter = { status: "terbuka" | "selesai"; type: ReconType | "" }

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

function href(f: Filter, page = 1) {
  const p = new URLSearchParams()
  if (f.status === "selesai") p.set("status", "selesai")
  if (f.type) p.set("jenis", f.type)
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/rekonsiliasi?${s}` : "/admin/rekonsiliasi"
}

function FilterChip({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
        active ? "border-transparent bg-tint text-primary-strong" : "border-border bg-card text-muted-foreground hover:text-ink"
      )}
    >
      {children}
    </Link>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="break-words text-ink">{children}</dd>
    </div>
  )
}

async function ReconList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const filter: Filter = {
    status: one(sp.status) === "selesai" ? "selesai" : "terbuka",
    type: isReconType(one(sp.jenis)) ? (one(sp.jenis) as ReconType) : "",
  }
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE

  let query = supabase
    .from("recon_issues")
    .select(
      `id, type, fab_no, sn, detail, status, resolution_note, resolved_at, created_at,
       resolver:profiles!recon_issues_resolved_by_fkey(full_name),
       sale:field_sales!recon_issues_field_sale_id_fkey(id, customer_name, ownership_type, sale_status,
         sales:profiles!field_sales_sales_id_fkey(full_name, sales_agent_code)),
       sub:subscriptions!recon_issues_fab_no_fkey(sales_agent_code, sales_agent_name, plan, activation_date, order_status)`,
      { count: "exact" }
    )
    .eq("status", filter.status)
    .order(filter.status === "selesai" ? "resolved_at" : "created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + PAGE_SIZE - 1)
  if (filter.type) query = query.eq("type", filter.type)

  // Jumlah terbuka per jenis untuk chip filter
  const countQueries = RECON_TYPES.map((t) =>
    supabase.from("recon_issues").select("id", { count: "exact", head: true }).eq("status", "terbuka").eq("type", t)
  )
  const [listRes, ...countRes] = await Promise.all([query, ...countQueries])

  if (listRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data rekonsiliasi gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const rows = listRes.data
  const openCounts = Object.fromEntries(RECON_TYPES.map((t, i) => [t, countRes[i].count ?? 0])) as Record<ReconType, number>
  const openTotal = RECON_TYPES.reduce((n, t) => n + openCounts[t], 0)
  const total = listRes.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // CPE Status terbaru per FAB (untuk jenis_beda dan info laporan)
  const fabs = [...new Set(rows.map((r) => r.fab_no).filter((f): f is string => !!f))]
  const cpeByFab = new Map<string, string | null>()
  if (fabs.length > 0) {
    const { data: bills } = await supabase
      .from("monthly_billings")
      .select("fab_no, cpe_status, period")
      .in("fab_no", fabs)
      .order("period", { ascending: false })
    for (const b of bills ?? []) if (!cpeByFab.has(b.fab_no)) cpeByFab.set(b.fab_no, b.cpe_status)
  }

  return (
    <>
      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 md:p-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          <FilterChip to={href({ ...filter, status: "terbuka" })} active={filter.status === "terbuka"}>
            Terbuka <span className="tabular-nums">{formatNumber(openTotal)}</span>
          </FilterChip>
          <FilterChip to={href({ ...filter, status: "selesai" })} active={filter.status === "selesai"}>
            Selesai
          </FilterChip>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Jenis">
          <FilterChip to={href({ ...filter, type: "" })} active={!filter.type}>
            Semua jenis
          </FilterChip>
          {RECON_TYPES.map((t) => (
            <FilterChip key={t} to={href({ ...filter, type: t })} active={filter.type === t}>
              {RECON_TYPE_LABEL[t]}
              {openCounts[t] > 0 ? <span className="tabular-nums">{formatNumber(openCounts[t])}</span> : null}
            </FilterChip>
          ))}
        </div>
        {filter.type ? <p className="text-sm text-muted-foreground">{RECON_TYPE_HINT[filter.type]}</p> : null}
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0
          ? filter.status === "terbuka"
            ? "Tidak ada pengecualian terbuka. Semua data penjualan sesuai laporan."
            : "Belum ada pengecualian yang diselesaikan."
          : `${formatNumber(total)} pengecualian ${filter.status} · halaman ${page} dari ${pages}`}
      </p>

      {rows.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const cpe = r.fab_no ? (cpeByFab.get(r.fab_no) ?? null) : null
            const snKnown = r.sn && r.type !== "sn_asing"
            return (
              <li key={r.id} className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={r.status === "terbuka" ? "warning" : "success"}>{RECON_TYPE_LABEL[r.type]}</Badge>
                      <span className="text-[13px] text-muted-foreground">{formatDateTime(r.created_at)}</span>
                    </div>
                    {r.detail ? <p className="text-ink">{r.detail}</p> : null}
                  </div>
                  {r.status === "terbuka" ? (
                    <ResolveDialog
                      id={r.id}
                      type={r.type}
                      sn={r.sn}
                      cpeStatus={cpe}
                      canApply={r.sale?.sale_status === "aktif"}
                    />
                  ) : null}
                </div>

                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Item label="SN">
                    {snKnown ? (
                      <Link
                        href={`/admin/modem/${encodeURIComponent(r.sn!)}`}
                        className="font-mono text-primary-strong underline-offset-4 hover:underline"
                      >
                        {r.sn}
                      </Link>
                    ) : (
                      <span className="font-mono">{r.sn ?? "-"}</span>
                    )}
                  </Item>
                  <Item label="FAB No.">
                    <span className="font-mono">{r.fab_no ?? "-"}</span>
                  </Item>
                  <Item label="Penjualan sales">
                    {r.sale ? (
                      <>
                        {r.sale.customer_name} · {OWNERSHIP_LABEL[r.sale.ownership_type]}
                        <span className="block text-[13px] text-muted-foreground">
                          {r.sale.sales?.full_name ?? "-"}
                          {r.sale.sales?.sales_agent_code ? ` · ${r.sale.sales.sales_agent_code}` : null}
                          {r.sale.sale_status !== "aktif" ? ` · ${SALE_STATUS_LABEL[r.sale.sale_status]}` : null}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Belum diinput</span>
                    )}
                  </Item>
                  <Item label="Laporan MyRepublic">
                    {r.sub ? (
                      <>
                        {r.sub.sales_agent_name ?? "-"}
                        {r.sub.sales_agent_code ? ` · ${r.sub.sales_agent_code}` : null}
                        <span className="block text-[13px] text-muted-foreground">
                          {[
                            r.sub.plan,
                            r.sub.order_status,
                            r.sub.activation_date ? `aktif ${formatDate(r.sub.activation_date)}` : null,
                            cpe,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "-"}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Belum ada di laporan</span>
                    )}
                  </Item>
                </dl>

                {r.status === "selesai" ? (
                  <div className="rounded-2xl bg-tint p-4 text-sm">
                    <p className="text-ink">{r.resolution_note}</p>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {r.resolver?.full_name ?? "-"} · {formatDateTime(r.resolved_at)}
                    </p>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      {pages > 1 ? (
        <nav aria-label="Halaman" className="flex items-center justify-between gap-2">
          {page > 1 ? (
            <Button variant="outline" render={<Link href={href(filter, page - 1)} />} nativeButton={false}>
              <ChevronLeft /> Sebelumnya
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground tabular-nums">
            {page} / {pages}
          </span>
          {page < pages ? (
            <Button variant="outline" render={<Link href={href(filter, page + 1)} />} nativeButton={false}>
              Berikutnya <ChevronRight />
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  )
}

// Membaca setelan hari dari app_settings untuk teks peringatan
async function DailyCheckAction() {
  await requireProfile("admin")
  const supabase = await createClient()
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["unmatched_alert_days", "pickup_after_days"])
  const get = (k: string, d: number) => Number.parseInt(data?.find((s) => s.key === k)?.value ?? "", 10) || d
  return <DailyCheckButton staleDays={get("unmatched_alert_days", 7)} pickupDays={get("pickup_after_days", 30)} />
}

export default function ReconPage({ searchParams }: PageProps<"/admin/rekonsiliasi">) {
  return (
    <>
      <PageHeader
        title="Rekonsiliasi"
        description="Pengecualian dari pencocokan laporan MyRepublic dengan penjualan sales. Selesaikan dengan catatan, atau terapkan perbaikan."
        actions={
          <Suspense fallback={<Skeleton className="h-11 w-56 rounded-full" />}>
            <DailyCheckAction />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-3xl" />
            <Skeleton className="h-64 w-full rounded-3xl" />
          </div>
        }
      >
        <ReconList searchParams={searchParams} />
      </Suspense>
    </>
  )
}
