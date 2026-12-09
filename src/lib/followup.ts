import type { FollowupType } from "@/lib/customer"

// Kunci app_settings untuk template WhatsApp per jenis follow-up (F-38).
// Cek instalasi (H+1) memakai template sapa.
export const WA_TEMPLATE_KEY: Record<FollowupType, string> = {
  cek_instalasi: "wa_template_sapa",
  sapa: "wa_template_sapa",
  reminder_bayar: "wa_template_bayar",
  konfirmasi_perbaikan: "wa_template_konfirmasi",
  tawar_perpanjangan: "wa_template_perpanjangan",
}

export const WA_TEMPLATE_PREFIX = "wa_template_"
export const WA_TEMPLATE_VARS = ["nama", "paket", "sales"] as const
export type WaTemplateVars = Record<(typeof WA_TEMPLATE_VARS)[number], string>

// Ganti {nama}, {paket}, {sales}. Variabel lain dibiarkan apa adanya.
export function fillTemplate(template: string, vars: WaTemplateVars): string {
  return template.replace(/\{(nama|paket|sales)\}/g, (_, k: keyof WaTemplateVars) => vars[k])
}

// Nomor HP Indonesia ke format 62… untuk wa.me. null jika tidak bisa dipakai.
export function waPhone(raw: string | null | undefined): string | null {
  let d = (raw ?? "").replace(/\D/g, "")
  if (d.startsWith("0")) d = "62" + d.slice(1)
  else if (d.startsWith("8")) d = "62" + d
  if (!/^62\d{8,13}$/.test(d)) return null
  return d
}

export function waLink(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}
