import type { createClient } from "@/lib/supabase/server"
import { fetchAll } from "@/lib/report-range"

type Supabase = Awaited<ReturnType<typeof createClient>>

export type AreaStockDevice = { sn: string; since: string | null; stale: boolean }
export type AreaStockSales = {
  id: string
  name: string
  code: string | null
  held: number
  oldest: string | null // dibawa_sejak modem tertua (ISO)
  devices: AreaStockDevice[]
}
export type AreaStockRow = {
  key: string
  name: string
  gudang: number
  dibawa: number
  total: number
  stale: number
  isWarehouse: boolean
  isArea: boolean // false untuk "Tanpa area" / "Gudang (area belum diatur)"
  sales: AreaStockSales[]
}
export type AreaStockTotal = { gudang: number; dibawa: number; total: number; stale: number }

// Stok belum terjual per area (keadaan saat ini):
//  * Dibawa sales: devices dibawa, dikelompokkan per profiles.area_id pemegang
//  * Di gudang: devices gudang, dihitung di area setting warehouse_area_id
//  * Lewat batas: dibawa sebelum staleCutoff (ISO)
export async function loadAreaStock(
  supabase: Supabase,
  staleCutoff: string
): Promise<{ rows: AreaStockRow[]; total: AreaStockTotal; error: boolean }> {
  const [areasRes, settingRes, gudangRes, holdersRes, dibawaRes] = await Promise.all([
    supabase.from("areas").select("id, name, sort_order").order("sort_order").order("name"),
    supabase.from("app_settings").select("value").eq("key", "warehouse_area_id").maybeSingle(),
    supabase.from("devices").select("id", { count: "exact", head: true }).eq("status", "gudang"),
    supabase.from("profiles").select("id, full_name, sales_agent_code, area_id"),
    fetchAll((a, b) =>
      supabase
        .from("v_stale_devices")
        .select("id, serial_number, holder_id, dibawa_sejak")
        .order("dibawa_sejak", { nullsFirst: false })
        .order("id")
        .range(a, b)
    ),
  ])
  const empty = { rows: [], total: { gudang: 0, dibawa: 0, total: 0, stale: 0 }, error: true }
  if (areasRes.error || gudangRes.error || dibawaRes.error) return empty

  const warehouseId = Number.parseInt(settingRes.data?.value ?? "", 10)
  const gudang = gudangRes.count ?? 0
  const profiles = new Map((holdersRes.data ?? []).map((p) => [p.id, p]))
  const cutoffMs = Date.parse(staleCutoff)
  const ms = (iso: string | null) => (iso ? Date.parse(iso) : Number.POSITIVE_INFINITY)

  // Kelompokkan modem dibawa per pemegang (urutan: tertua dulu)
  const bySales = new Map<string, AreaStockSales>()
  for (const d of dibawaRes.data) {
    if (!d.holder_id || !d.serial_number) continue
    let s = bySales.get(d.holder_id)
    if (!s) {
      const p = profiles.get(d.holder_id)
      s = {
        id: d.holder_id,
        name: p?.full_name ?? "-",
        code: p?.sales_agent_code ?? null,
        held: 0,
        oldest: null,
        devices: [],
      }
      bySales.set(d.holder_id, s)
    }
    s.held += 1
    if (d.dibawa_sejak && ms(d.dibawa_sejak) < ms(s.oldest)) s.oldest = d.dibawa_sejak
    s.devices.push({ sn: d.serial_number, since: d.dibawa_sejak, stale: ms(d.dibawa_sejak) < cutoffMs })
  }

  const salesOfArea = new Map<number | null, AreaStockSales[]>()
  for (const s of bySales.values()) {
    const areaId = profiles.get(s.id)?.area_id ?? null
    salesOfArea.set(areaId, [...(salesOfArea.get(areaId) ?? []), s])
  }

  const build = (
    key: string,
    name: string,
    sales: AreaStockSales[],
    g: number,
    isWarehouse: boolean,
    isArea: boolean
  ) => {
    sales.sort((a, b) => b.held - a.held || a.name.localeCompare(b.name, "id"))
    const dibawa = sales.reduce((n, s) => n + s.held, 0)
    const stale = sales.reduce((n, s) => n + s.devices.filter((d) => d.stale).length, 0)
    return { key, name, gudang: g, dibawa, total: g + dibawa, stale, isWarehouse, isArea, sales }
  }

  const areas = areasRes.data
  const warehouseFound = areas.some((a) => a.id === warehouseId)
  const rows: AreaStockRow[] = areas.map((a) => {
    const isWarehouse = a.id === warehouseId
    return build(`a${a.id}`, a.name, salesOfArea.get(a.id) ?? [], isWarehouse ? gudang : 0, isWarehouse, true)
  })
  // Pemegang dengan area yang sudah dihapus ikut "Tanpa area"
  const known = new Set(areas.map((a) => a.id))
  const orphan = [...salesOfArea.entries()].filter(([k]) => k == null || !known.has(k)).flatMap(([, v]) => v)
  if (orphan.length) rows.push(build("none", "Tanpa area", orphan, 0, false, false))
  if (!warehouseFound && gudang > 0) rows.push(build("gudang", "Gudang (area belum diatur)", [], gudang, true, false))

  const total = rows.reduce<AreaStockTotal>(
    (t, r) => ({
      gudang: t.gudang + r.gudang,
      dibawa: t.dibawa + r.dibawa,
      total: t.total + r.total,
      stale: t.stale + r.stale,
    }),
    { gudang: 0, dibawa: 0, total: 0, stale: 0 }
  )
  return { rows, total, error: false }
}
