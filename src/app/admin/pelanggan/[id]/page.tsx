import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ChevronLeft, ClipboardPen, Router } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatRupiah } from "@/lib/format"
import { MAP_STATUS_LABEL, MAP_STATUS_VARIANT, isMapStatus } from "@/lib/customer"
import { INCOMPLETE_LABEL, NO_SALES_LABEL, isIncomplete } from "@/lib/sale"
import { periodLabel } from "@/lib/performance"
import { PHOTO_BUCKET } from "@/lib/photo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DeviceStatusBadge } from "@/components/device-status-badge"
import {
  FollowupHistory,
  PickupHistory,
  TicketHistory,
  type FollowupItem,
  type PickupItem,
  type TicketItem,
} from "@/components/customer/customer-history"
import { SALE_SELECT, SaleCard, type SaleRow } from "@/app/admin/modem/[sn]/_components/sale-card"
import { CreatePickupDialog } from "./_components/create-pickup-dialog"
import { CreateTicketDialog } from "./_components/create-ticket-dialog"
import { ReassignDialog } from "./_components/reassign-dialog"

export const metadata: Metadata = { title: "Detail pelanggan" }

async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireProfile("admin")
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const supabase = await createClient()

  const { data: sale } = await supabase
    .from("field_sales")
    .select(`${SALE_SELECT}, sales_id, device:devices!field_sales_device_id_fkey(serial_number, status)` as const)
    .eq("id", id)
    .maybeSingle()
  if (!sale) notFound()

  const [statusRes, billsRes, followRes, ticketRes, pickupRes, salesRes] = await Promise.all([
    supabase.from("v_customer_status").select("map_status").eq("field_sale_id", id).maybeSingle(),
    sale.fab_no
      ? supabase
          .from("monthly_billings")
          .select("period, service_status, invoice_status, invoice_amount, payment_amount, cpe_status")
          .eq("fab_no", sale.fab_no)
          .order("period", { ascending: false })
          .limit(12)
      : Promise.resolve({ data: [] as never[] }),
    supabase
      .from("followups")
      .select(
        "id, type, status, due_at, result, channel, rating, notes, done_at, contacted_at, next_followup_at, assignee:profiles!followups_assigned_to_fkey(full_name)"
      )
      .eq("field_sale_id", id)
      .order("due_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("tickets")
      .select("id, category, status, description, admin_note, reopen_count, created_at, resolved_at")
      .eq("field_sale_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("device_pickups")
      .select(
        "id, status, reason, note, scheduled_at, picked_at, hold_until, created_at, assignee:profiles!device_pickups_assigned_to_fkey(full_name)"
      )
      .eq("field_sale_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, full_name, sales_agent_code")
      .eq("role", "sales")
      .eq("is_active", true)
      .order("full_name"),
  ])

  const bills = billsRes.data ?? []
  const photoPaths = [sale.photo_house_path, sale.photo_device_path].filter((p): p is string => !!p)
  const photoUrls = new Map<string, string>()
  if (photoPaths.length > 0) {
    const { data: signed } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(photoPaths, 600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) photoUrls.set(s.path, s.signedUrl)
  }

  const followups: FollowupItem[] = (followRes.data ?? []).map(({ assignee, ...f }) => ({
    ...f,
    assignee: assignee?.full_name ?? null,
  }))
  const tickets: TicketItem[] = ticketRes.data ?? []
  const pickups: PickupItem[] = (pickupRes.data ?? []).map(({ assignee, ...p }) => ({
    ...p,
    assignee: assignee?.full_name ?? null,
  }))
  const mapStatus = isMapStatus(statusRes.data?.map_status) ? statusRes.data.map_status : null
  const active = sale.sale_status === "aktif"
  const sn = sale.device?.serial_number ?? ""
  const canCreatePickup =
    active &&
    !!sale.device &&
    ["terjual", "aktif"].includes(sale.device.status) &&
    !pickups.some((p) => p.status === "perlu_ditarik" || p.status === "dijadwalkan")

  return (
    <>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-2">
          <Link
            href="/admin/pelanggan"
            className="inline-flex w-fit items-center gap-1 rounded-full text-sm text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <ChevronLeft className="size-4" /> Pelanggan
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">{sale.customer_name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {mapStatus ? <Badge variant={MAP_STATUS_VARIANT[mapStatus]}>{MAP_STATUS_LABEL[mapStatus]}</Badge> : null}
            {sale.device ? <DeviceStatusBadge status={sale.device.status} /> : null}
            {!active ? <Badge variant="neutral">Penjualan dibatalkan</Badge> : null}
            {isIncomplete(sale) ? <Badge variant="warning">{INCOMPLETE_LABEL}</Badge> : null}
            {active && !sale.sales_id ? <Badge variant="neutral">{NO_SALES_LABEL}</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {sn ? (
            <Button
              variant="outline"
              render={<Link href={`/admin/modem/${encodeURIComponent(sn)}`} />}
              nativeButton={false}
            >
              <Router /> Modem {sn}
            </Button>
          ) : null}
          {active && sale.is_legacy ? (
            <Button
              variant={isIncomplete(sale) ? "default" : "outline"}
              render={<Link href={`/admin/pelanggan/${id}/lengkapi`} />}
              nativeButton={false}
            >
              <ClipboardPen /> Lengkapi data
            </Button>
          ) : null}
          {active ? <CreateTicketDialog id={id} customerName={sale.customer_name} /> : null}
          {canCreatePickup ? <CreatePickupDialog id={id} customerName={sale.customer_name} sn={sn} /> : null}
          {active ? (
            <ReassignDialog
              id={id}
              customerName={sale.customer_name}
              currentSales={sale.sales?.full_name ?? null}
              sales={(salesRes.data ?? [])
                .filter((s) => s.id !== sale.sales_id)
                .map((s) => ({
                  value: s.id,
                  label: s.sales_agent_code ? `${s.full_name} · ${s.sales_agent_code}` : s.full_name,
                }))}
            />
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <SaleCard sale={sale as SaleRow} sn={sn} photoUrls={photoUrls} billing={bills[0]} canCancel={false} />

        <div className="flex flex-col gap-4 md:gap-6">
          <section className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 md:p-6">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Tagihan bulanan</h2>
            {bills.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada data tagihan dari laporan MyRepublic.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {bills.map((b) => (
                  <li
                    key={b.period}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="font-medium text-ink">{periodLabel(b.period)}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={/^activ/i.test(b.service_status ?? "") ? "success" : "warning"}>
                        {b.service_status ?? "-"}
                      </Badge>
                      <Badge variant={(b.invoice_status ?? "").toUpperCase() === "PAID" ? "success" : "warning"}>
                        {b.invoice_status ?? "-"}
                      </Badge>
                      <span className="text-[13px] text-muted-foreground tabular-nums">
                        {formatRupiah(b.invoice_amount)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <FollowupHistory items={followups} />
          <TicketHistory items={tickets} hrefBase="/admin/keluhan" />
          <PickupHistory items={pickups} />
        </div>
      </div>
    </>
  )
}

export default function AdminCustomerDetailPage({ params }: PageProps<"/admin/pelanggan/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full rounded-3xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-[480px] rounded-3xl" />
            <Skeleton className="h-[480px] rounded-3xl" />
          </div>
        </div>
      }
    >
      <CustomerDetail params={params} />
    </Suspense>
  )
}
