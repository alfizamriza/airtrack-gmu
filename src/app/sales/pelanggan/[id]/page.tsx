import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ChevronLeft, ClipboardPen, MapPin, MessageSquareWarning, Phone } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate } from "@/lib/format"
import { MAP_STATUS_LABEL, MAP_STATUS_VARIANT, isMapStatus } from "@/lib/customer"
import { periodLabel } from "@/lib/performance"
import {
  INCOMPLETE_LABEL,
  MATCH_STATUS_LABEL,
  OWNERSHIP_LABEL,
  SALE_CHANNEL_LABEL,
  isIncomplete,
  joinAddress,
} from "@/lib/sale"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  FollowupHistory,
  PickupHistory,
  TicketHistory,
  type FollowupItem,
  type PickupItem,
  type TicketItem,
} from "@/components/customer/customer-history"

export const metadata: Metadata = { title: "Detail pelanggan" }

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

// Detail pelanggan milik sales (RLS: hanya pelanggan yang dipegangnya)
async function SalesCustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireProfile("sales")
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const supabase = await createClient()

  const { data: c } = await supabase
    .from("field_sales")
    .select(
      "id, sales_id, customer_name, customer_phone, address, village, ownership_type, match_status, sale_status, sale_channel, agent_name, sold_at, lat, lng, photo_house_path, photo_device_path, is_legacy, fab_no, plan:plans(name), area:areas(name), device:devices!field_sales_device_id_fkey(serial_number), subscription:subscriptions!field_sales_fab_no_fkey(order_status, activation_date)"
    )
    .eq("id", id)
    .eq("sales_id", me.id)
    .maybeSingle()
  if (!c) notFound()

  const [statusRes, billRes, followRes, ticketRes, pickupRes] = await Promise.all([
    supabase.from("v_customer_status").select("map_status").eq("field_sale_id", id).maybeSingle(),
    c.fab_no
      ? supabase
          .from("monthly_billings")
          .select("period, service_status, invoice_status")
          .eq("fab_no", c.fab_no)
          .order("period", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("followups")
      .select("id, type, status, due_at, result, channel, rating, notes, done_at, contacted_at, next_followup_at")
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
      .select("id, status, reason, note, scheduled_at, picked_at, hold_until, created_at")
      .eq("field_sale_id", id)
      .order("created_at", { ascending: false }),
  ])

  const mapStatus = isMapStatus(statusRes.data?.map_status) ? statusRes.data.map_status : null
  const bill = billRes.data
  const followups: FollowupItem[] = followRes.data ?? []
  const tickets: TicketItem[] = ticketRes.data ?? []
  const pickups: PickupItem[] = pickupRes.data ?? []
  const incomplete = isIncomplete(c)
  const btn =
    "flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-card font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
  const btnOff =
    "flex h-12 items-center justify-center gap-2 rounded-full border border-dashed border-border font-medium text-muted-foreground"

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{c.customer_name}</h1>
        <div className="flex flex-wrap gap-2">
          {mapStatus ? <Badge variant={MAP_STATUS_VARIANT[mapStatus]}>{MAP_STATUS_LABEL[mapStatus]}</Badge> : null}
          {c.sale_status !== "aktif" ? <Badge variant="neutral">Dibatalkan</Badge> : null}
          {incomplete ? <Badge variant="warning">{INCOMPLETE_LABEL}</Badge> : null}
        </div>
      </div>

      {/* Pelanggan lama: sales pemilik melengkapi data kapan saja (tanpa batas 24 jam) */}
      {c.is_legacy && c.sale_status === "aktif" ? (
        <Link
          href={`/sales/pelanggan/${c.id}/lengkapi`}
          className={
            incomplete
              ? "flex items-center gap-3 rounded-3xl border-2 border-primary bg-tint p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              : "flex items-center gap-3 rounded-3xl border border-border bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          }
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ClipboardPen className="size-5" />
          </span>
          <span className="flex flex-1 flex-col">
            <span className="font-medium text-ink">{incomplete ? "Lengkapi data" : "Ubah data pelanggan lama"}</span>
            <span className="text-sm text-muted-foreground">
              {incomplete
                ? "Pelanggan lama dari laporan. Isi nama asli, HP, alamat, GPS, dan foto."
                : "Data sudah lengkap. Perbarui bila ada yang berubah."}
            </span>
          </span>
        </Link>
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="grid grid-cols-2 gap-2">
          {c.customer_phone ? (
            <a href={`tel:${c.customer_phone}`} className={btn}>
              <Phone className="size-4" /> Telepon
            </a>
          ) : (
            <span className={btnOff}>
              <Phone className="size-4" /> HP belum ada
            </span>
          )}
          {c.lat != null && c.lng != null ? (
            <a
              href={`https://www.google.com/maps?q=${c.lat},${c.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className={btn}
            >
              <MapPin className="size-4" /> Peta
            </a>
          ) : (
            <span className={btnOff}>
              <MapPin className="size-4" /> GPS belum ada
            </span>
          )}
        </div>
        {c.sale_status === "aktif" ? (
          <Link
            href={`/sales/keluhan/baru?pelanggan=${c.id}`}
            className="flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-card font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <MessageSquareWarning className="size-4" /> Laporkan keluhan
          </Link>
        ) : null}
        <dl className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Row label="Alamat">
              {joinAddress(c.address, c.village)}
              {c.area ? <span className="block text-[13px] text-muted-foreground">{c.area.name}</span> : null}
            </Row>
          </div>
          <Row label="HP/WA">
            <span className="font-mono tabular-nums">{c.customer_phone ?? "-"}</span>
          </Row>
          <Row label="SN">
            <span className="font-mono tabular-nums break-all">{c.device?.serial_number ?? "-"}</span>
          </Row>
          <Row label="Paket">
            {c.plan?.name ?? "-"} · {OWNERSHIP_LABEL[c.ownership_type]}
          </Row>
          <Row label="Dipasang">
            <span className="tabular-nums">{formatDate(c.sold_at)}</span>
          </Row>
          {/* Pilihan kanal sudah disembunyikan dari form jual; hanya data lama yang bertanda agen */}
          {c.sale_channel === "agen" ? (
            <Row label="Cara penjualan">
              {SALE_CHANNEL_LABEL[c.sale_channel]}
              {c.agent_name ? ` · ${c.agent_name}` : null}
            </Row>
          ) : null}
          <Row label="Laporan">{MATCH_STATUS_LABEL[c.match_status]}</Row>
          {c.fab_no ? (
            <Row label="FAB No">
              <span className="font-mono tabular-nums">{c.fab_no}</span>
            </Row>
          ) : null}
          {c.subscription?.activation_date ? (
            <Row label="Aktivasi">
              <span className="tabular-nums">{formatDate(c.subscription.activation_date)}</span>
            </Row>
          ) : null}
        </dl>
        {bill ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-tint p-4">
            <span className="text-[13px] font-medium text-muted-foreground">Tagihan {periodLabel(bill.period)}</span>
            <div className="flex flex-wrap gap-2">
              <Badge variant={/^activ/i.test(bill.service_status ?? "") ? "success" : "warning"}>
                Layanan: {bill.service_status ?? "-"}
              </Badge>
              <Badge variant={(bill.invoice_status ?? "").toUpperCase() === "PAID" ? "success" : "warning"}>
                Tagihan: {bill.invoice_status ?? "-"}
              </Badge>
            </div>
          </div>
        ) : null}
      </section>

      <FollowupHistory items={followups} />
      <TicketHistory items={tickets} />
      <PickupHistory items={pickups} />
    </>
  )
}

export default function SalesCustomerDetailPage({ params }: PageProps<"/sales/pelanggan/[id]">) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
      <Link
        href="/sales/pelanggan"
        className="inline-flex h-11 w-fit items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <ChevronLeft className="size-5" /> Pelanggan saya
      </Link>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-9 w-48 rounded-full" />
            <Skeleton className="h-72 rounded-3xl" />
            <Skeleton className="h-40 rounded-3xl" />
          </div>
        }
      >
        <SalesCustomerDetail params={params} />
      </Suspense>
    </div>
  )
}
