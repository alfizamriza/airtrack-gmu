import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, Handshake } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatNumber, todayWib } from "@/lib/format"
import { AGENT_STATUS_LABEL, AGENT_STATUS_VARIANT } from "@/lib/agent"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { RecruitDialog } from "./_components/recruit-dialog"
import { DeleteRecruitButton } from "./_components/delete-recruit-button"

export const metadata: Metadata = { title: "Rekrut agen" }

// Rekrut agen/mitra baru. Dihitung sebagai AGEN di laporan performa setelah
// diverifikasi admin, pada tanggal verifikasi (05 PANDUAN langkah 5).
async function RecruitList() {
  const me = await requireProfile("sales")
  const supabase = await createClient()
  // todayWib() membaca jam: aman karena setelah createClient() (io())
  const monthStart = `${todayWib().slice(0, 7)}-01T00:00:00+07:00`

  const [listRes, areasRes, profileRes] = await Promise.all([
    supabase
      .from("agent_recruits")
      .select("id, agent_name, agent_phone, area_id, note, status, recruited_at, verified_at, area:areas(name)")
      .eq("sales_id", me.id)
      .order("recruited_at", { ascending: false })
      .limit(300),
    supabase.from("areas").select("id, name").order("sort_order").order("name"),
    supabase.from("profiles").select("area_id").eq("id", me.id).maybeSingle(),
  ])

  if (listRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Daftar agen gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }

  const rows = listRes.data
  const areas = (areasRes.data ?? []).map((a) => ({ value: String(a.id), label: a.name }))
  const defaultAreaId = profileRes.data?.area_id ?? null
  const verifiedThisMonth = rows.filter(
    (r) => r.status === "terverifikasi" && r.verified_at && Date.parse(r.verified_at) >= Date.parse(monthStart)
  ).length
  const waiting = rows.filter((r) => r.status === "calon").length

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 rounded-3xl border border-border bg-card p-4">
          <span className="text-[13px] font-medium text-muted-foreground">Terverifikasi bulan ini</span>
          <span className="text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {formatNumber(verifiedThisMonth)}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-3xl border border-border bg-card p-4">
          <span className="text-[13px] font-medium text-muted-foreground">Menunggu verifikasi</span>
          <span className="text-3xl font-semibold tracking-tight text-ink tabular-nums">{formatNumber(waiting)}</span>
        </div>
      </div>

      <RecruitDialog areas={areas} defaultAreaId={defaultAreaId} />

      {rows.length === 0 ? (
        <div className="flex items-start gap-3 rounded-3xl border border-border bg-card p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary-strong">
            <Handshake className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-ink">Belum ada agen</span>
            <span className="text-sm text-muted-foreground">
              Catat setiap agen/mitra baru yang Anda rekrut. Admin akan memverifikasinya.
            </span>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-3xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-ink">{r.agent_name}</span>
                <Badge variant={AGENT_STATUS_VARIANT[r.status]}>{AGENT_STATUS_LABEL[r.status]}</Badge>
              </div>
              <span className="text-[13px] text-muted-foreground">
                <span className="tabular-nums">{r.agent_phone}</span>
                {r.area ? ` · ${r.area.name}` : ""}
                <br />
                Dicatat <span className="tabular-nums">{formatDate(r.recruited_at)}</span>
                {r.verified_at ? (
                  <>
                    {" "}
                    · {r.status === "terverifikasi" ? "diverifikasi" : "diperiksa"}{" "}
                    <span className="tabular-nums">{formatDate(r.verified_at)}</span>
                  </>
                ) : null}
              </span>
              {r.note ? <span className="text-sm text-ink">{r.note}</span> : null}
              {r.status === "calon" ? (
                <div className="flex flex-wrap gap-2">
                  <RecruitDialog
                    areas={areas}
                    defaultAreaId={defaultAreaId}
                    recruit={{
                      id: r.id,
                      agent_name: r.agent_name,
                      agent_phone: r.agent_phone,
                      area_id: r.area_id,
                      note: r.note,
                    }}
                  />
                  <DeleteRecruitButton id={r.id} name={r.agent_name} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function SalesAgenPage() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
      <Link
        href="/sales/beranda"
        className="inline-flex h-11 w-fit items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <ChevronLeft className="size-5" /> Beranda
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Rekrut agen</h1>
        <p className="text-sm text-muted-foreground">
          Agen/mitra baru yang Anda rekrut. Dihitung sebagai AGEN di laporan setelah diverifikasi admin.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-24 rounded-3xl" />
              <Skeleton className="h-24 rounded-3xl" />
            </div>
            <Skeleton className="h-12 rounded-full" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        }
      >
        <RecruitList />
      </Suspense>
    </div>
  )
}
