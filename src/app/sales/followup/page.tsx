import type { Metadata } from "next"
import { Suspense } from "react"
import { ClipboardList, PackageMinus } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatDateTime, todayWib } from "@/lib/format"
import { WA_TEMPLATE_KEY, fillTemplate, waLink, waPhone } from "@/lib/followup"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"
import { SegmentTabs } from "@/components/sales/segment-tabs"
import { FollowupCard, type FollowupTask } from "./_components/followup-card"
import { PickupCard, type PickupTask } from "./_components/pickup-card"

export const metadata: Metadata = { title: "Follow-up" }

const LIMIT = 200

type Tab = "followup" | "penarikan"

function PickupList({ tasks, userId }: { tasks: PickupTask[]; userId: string }) {
  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-8 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
          <PackageMinus className="size-5" />
        </span>
        <p className="font-medium text-ink">Tidak ada tugas penarikan</p>
        <p className="text-sm text-muted-foreground">
          Tugas muncul setelah admin menjadwalkan Anda untuk menarik modem sewa pelanggan yang tidak diperpanjang.
        </p>
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {tasks.map((t) => (
        <PickupCard key={t.id} task={t} userId={userId} />
      ))}
    </ul>
  )
}

function Group({ title, tasks, today }: { title: string; tasks: FollowupTask[]; today: string }) {
  if (tasks.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-ink">
        {title} <span className="text-muted-foreground tabular-nums">({tasks.length})</span>
      </h2>
      <ul className="flex flex-col gap-3">
        {tasks.map((t) => (
          <FollowupCard key={t.id} task={t} today={today} />
        ))}
      </ul>
    </section>
  )
}

// F-36 – F-39, F-52: tugas follow-up dan penarikan milik sales ini
async function FollowupLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const me = await requireProfile("sales")
  const sp = await searchParams
  const tab: Tab = sp.tab === "penarikan" ? "penarikan" : "followup"
  const supabase = await createClient()
  const today = todayWib()

  const [taskRes, tplRes, pickupRes] = await Promise.all([
    supabase
      .from("followups")
      .select(
        "id, type, due_at, channel, contacted_at, field_sale:field_sales(id, customer_name, customer_phone, address, village, plan:plans(name))"
      )
      .eq("assigned_to", me.id)
      .eq("status", "terjadwal")
      .order("due_at")
      .order("id")
      .limit(LIMIT),
    supabase.from("app_settings").select("key, value").like("key", "wa\\_template\\_%"),
    supabase
      .from("device_pickups")
      .select(
        "id, reason, note, scheduled_at, device:devices!device_pickups_device_id_fkey(serial_number), field_sale:field_sales!device_pickups_field_sale_id_fkey(customer_name, customer_phone, address, village, lat, lng)"
      )
      .eq("assigned_to", me.id)
      .in("status", ["perlu_ditarik", "dijadwalkan"])
      .order("scheduled_at", { nullsFirst: false })
      .order("id")
      .limit(LIMIT),
  ])

  if (taskRes.error || pickupRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Tugas gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }

  const templates = new Map((tplRes.data ?? []).map((s) => [s.key, s.value]))
  const tasks: FollowupTask[] = taskRes.data.map((f) => {
    const fs = f.field_sale
    const phone = waPhone(fs?.customer_phone)
    const tpl = templates.get(WA_TEMPLATE_KEY[f.type]) ?? ""
    const text = fs
      ? fillTemplate(tpl, { nama: fs.customer_name, paket: fs.plan?.name ?? "MyRepublic Air", sales: me.full_name })
      : ""
    return {
      id: f.id,
      type: f.type,
      dueLabel: formatDate(f.due_at),
      overdue: f.due_at < today,
      channel: f.channel,
      contactedLabel: f.contacted_at ? formatDateTime(f.contacted_at) : null,
      customer: fs
        ? {
            id: fs.id,
            name: fs.customer_name,
            phone: fs.customer_phone,
            address: fs.village ? `${fs.address}, ${fs.village}` : fs.address,
            plan: fs.plan?.name ?? null,
          }
        : null,
      waHref: phone ? waLink(phone, text) : null,
      telHref: fs?.customer_phone ? `tel:${fs.customer_phone.replace(/[^\d+]/g, "")}` : null,
    }
  })

  const pickups: PickupTask[] = (pickupRes.data ?? []).map((p) => {
    const fs = p.field_sale
    return {
      id: p.id,
      customerName: fs?.customer_name ?? "Pelanggan",
      address: fs ? (fs.village ? `${fs.address}, ${fs.village}` : fs.address) : "-",
      phone: fs?.customer_phone ?? null,
      telHref: fs?.customer_phone ? `tel:${fs.customer_phone.replace(/[^\d+]/g, "")}` : null,
      mapHref: fs?.lat != null && fs?.lng != null ? `https://www.google.com/maps?q=${fs.lat},${fs.lng}` : null,
      sn: p.device?.serial_number ?? "-",
      reason: p.reason,
      note: p.note,
      scheduledLabel: p.scheduled_at ? formatDate(p.scheduled_at) : null,
      overdue: !!p.scheduled_at && p.scheduled_at < today,
      isToday: p.scheduled_at === today,
    }
  })
  const tabs = (
    <SegmentTabs
      label="Jenis tugas"
      active={tab}
      tabs={[
        { value: "followup", label: "Follow-up", href: "/sales/followup", count: tasks.length },
        { value: "penarikan", label: "Penarikan", href: "/sales/followup?tab=penarikan", count: pickups.length },
      ]}
    />
  )
  if (tab === "penarikan") {
    return (
      <>
        {tabs}
        <PickupList tasks={pickups} userId={me.id} />
      </>
    )
  }

  const due = tasks.filter((_, i) => taskRes.data[i].due_at <= today)
  const upcoming = tasks.filter((_, i) => taskRes.data[i].due_at > today)

  if (tasks.length === 0) {
    return (
      <>
        {tabs}
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-8 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
            <ClipboardList className="size-5" />
          </span>
          <p className="font-medium text-ink">Tidak ada tugas follow-up</p>
          <p className="text-sm text-muted-foreground">
            Tugas muncul otomatis setelah penjualan (H+1 dan H+7), saat tagihan pelanggan belum dibayar, atau saat
            keluhan menunggu konfirmasi.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      {tabs}
      {due.length === 0 ? (
        <p className="rounded-3xl border border-border bg-card p-5 text-center text-muted-foreground">
          Tugas hari ini sudah beres.
        </p>
      ) : null}
      <Group title="Hari ini" tasks={due} today={today} />
      <Group title="Mendatang" tasks={upcoming} today={today} />
    </>
  )
}

export default function SalesFollowupPage({ searchParams }: PageProps<"/sales/followup">) {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Follow-up</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-full rounded-full" />
            <Skeleton className="h-60 rounded-3xl" />
            <Skeleton className="h-60 rounded-3xl" />
          </div>
        }
      >
        <FollowupLoader searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
