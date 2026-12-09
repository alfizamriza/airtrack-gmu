// Template eskalasi keluhan ke grup WhatsApp MyRepublic (format dari grup asli).
// Murni: dipakai di Server Component untuk menyiapkan teks yang disalin.
import { CPE_LIGHT_LABEL, TICKET_CATEGORY_LABEL, isCpeLight, type TicketCategory } from "@/lib/customer"

export type EscalationData = {
  customerName: string
  subscriptionId: string | null
  snCpe: string | null
  msisdn: string | null
  lat: number | null
  lng: number | null
  address: string | null
  village: string | null
  areaName: string | null
  category: TicketCategory
  description: string
  cpeLights: string[]
  cpeLightOther: string | null
  speedtestNote: string | null
  speedtestDownload: number | null
  speedtestUpload: number | null
  speedtestPing: number | null
  webguiNote: string | null
}

const DASH = "-"

function orDash(v: string | null | undefined): string {
  const s = (v ?? "").trim()
  return s === "" ? DASH : s
}

function summary(category: TicketCategory, description: string): string {
  const first = description.trim().split(/\r?\n/)[0] ?? ""
  const short = first.length > 80 ? `${first.slice(0, 77).trimEnd()}...` : first
  return short ? `${TICKET_CATEGORY_LABEL[category]} - ${short}` : TICKET_CATEGORY_LABEL[category]
}

// "Merah dan hijau", "Merah, hijau, dan berkedip", ditambah isian Lainnya
export function cpeLightText(lights: string[], other: string | null): string {
  const parts = lights
    .filter(isCpeLight)
    .map((l, i) => (i === 0 ? CPE_LIGHT_LABEL[l] : CPE_LIGHT_LABEL[l].toLowerCase()))
  const o = (other ?? "").trim()
  if (o) parts.push(parts.length ? o.charAt(0).toLowerCase() + o.slice(1) : o)
  if (parts.length === 0) return DASH
  if (parts.length === 1) return parts[0]
  if (parts.length === 2) return `${parts[0]} dan ${parts[1]}`
  return `${parts.slice(0, -1).join(", ")}, dan ${parts[parts.length - 1]}`
}

function num(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(n)
}

export function speedtestText(
  d: Pick<EscalationData, "speedtestNote" | "speedtestDownload" | "speedtestUpload" | "speedtestPing">
): string {
  const nums = [
    d.speedtestDownload != null ? `download ${num(d.speedtestDownload)} Mbps` : null,
    d.speedtestUpload != null ? `upload ${num(d.speedtestUpload)} Mbps` : null,
    d.speedtestPing != null ? `ping ${num(d.speedtestPing)} ms` : null,
  ].filter(Boolean)
  const note = (d.speedtestNote ?? "").trim()
  if (!note && nums.length === 0) return DASH
  if (!nums.length) return note
  return note ? `${note} (${nums.join(", ")})` : nums.join(", ")
}

export function escalationText(no: number, d: EscalationData): string {
  const address = [d.address, d.village, d.areaName]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(", ")
  const longlat = d.lat != null && d.lng != null ? `${d.lat}, ${d.lng}` : DASH
  const webgui = (d.webguiNote ?? "").trim() || "Belum dilakukan/dilampirkan"
  return [
    `${no}. Pelanggan ${d.customerName}`,
    `CID: ${orDash(d.subscriptionId)}`,
    `Nama: ${d.customerName}`,
    `SN: ${orDash(d.snCpe)}`,
    `MSISDN: ${orDash(d.msisdn)}`,
    `Longlat: ${longlat}`,
    `Alamat: ${orDash(address)}`,
    "",
    `Keluhan: ${summary(d.category, d.description)}`,
    "",
    `Note: ${orDash(d.description)}`,
    "",
    `Indikator Lampu CPE: ${cpeLightText(d.cpeLights, d.cpeLightOther)}`,
    "",
    `Hasil Speedtest: ${speedtestText(d)}`,
    "",
    `Hasil Cek Web GUI: ${webgui}`,
  ].join("\n")
}

// Beberapa tiket: daftar bernomor, dipisah satu baris kosong
export function escalationList(items: EscalationData[]): string {
  return items.map((d, i) => escalationText(i + 1, d)).join("\n\n")
}

// Kolom yang dibutuhkan dari tickets + field_sales + devices + subscriptions (PostgREST select)
export const ESCALATION_TICKET_COLUMNS =
  "category, description, cpe_lights, cpe_light_other, speedtest_note, speedtest_download_mbps, speedtest_upload_mbps, speedtest_ping_ms, webgui_note"
export const ESCALATION_SALE_COLUMNS =
  "customer_name, address, village, lat, lng, area:areas(name), device:devices!field_sales_device_id_fkey(serial_number, status), subscription:subscriptions!field_sales_fab_no_fkey(subscription_id, msisdn)"

type TicketPart = {
  category: TicketCategory
  description: string
  cpe_lights: string[]
  cpe_light_other: string | null
  speedtest_note: string | null
  speedtest_download_mbps: number | null
  speedtest_upload_mbps: number | null
  speedtest_ping_ms: number | null
  webgui_note: string | null
}
type SalePart = {
  customer_name: string
  address: string | null
  village: string | null
  lat: number | null
  lng: number | null
  area: { name: string } | null
  // SN modem yang sedang terpasang (ikut berganti saat tukar unit), bukan subscriptions.sn_cpe
  device: { serial_number: string } | null
  subscription: { subscription_id: string | null; msisdn: string | null } | null
}

export function toEscalationData(t: TicketPart, fs: SalePart): EscalationData {
  return {
    customerName: fs.customer_name,
    subscriptionId: fs.subscription?.subscription_id ?? null,
    snCpe: fs.device?.serial_number ?? null,
    msisdn: fs.subscription?.msisdn ?? null,
    lat: fs.lat,
    lng: fs.lng,
    address: fs.address,
    village: fs.village,
    areaName: fs.area?.name ?? null,
    category: t.category,
    description: t.description,
    cpeLights: t.cpe_lights ?? [],
    cpeLightOther: t.cpe_light_other,
    speedtestNote: t.speedtest_note,
    speedtestDownload: t.speedtest_download_mbps,
    speedtestUpload: t.speedtest_upload_mbps,
    speedtestPing: t.speedtest_ping_ms,
    webguiNote: t.webgui_note,
  }
}
