import { z } from "zod"
import { WA_TEMPLATE_PREFIX } from "@/lib/followup"

const id = z.coerce.number().int().positive().optional()
const text = (label: string, max = 100) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`)
const code = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{3,20}$/, `${label} berupa angka.`)
const optionalCode = (label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{3,20}$/.test(v), `${label} berupa angka.`)
const optionalText = (max = 100) => z.string().trim().max(max, "Terlalu panjang.")

// Titik pusat area (desimal, titik sebagai pemisah): dipakai lingkaran "belum ada GPS" di peta
const coord = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine(
      (v) => v === "" || (/^-?\d{1,3}(\.\d+)?$/.test(v) && Number(v) >= min && Number(v) <= max),
      `${label} tidak valid.`
    )

export const areaSchema = z
  .object({
    id,
    name: text("Nama area"),
    center_lat: coord("Latitude", -90, 90).optional().default(""),
    center_lng: coord("Longitude", -180, 180).optional().default(""),
  })
  .superRefine((v, ctx) => {
    if ((v.center_lat === "") !== (v.center_lng === "")) {
      ctx.addIssue({
        code: "custom",
        path: [v.center_lat === "" ? "center_lat" : "center_lng"],
        message: "Isi latitude dan longitude, atau kosongkan keduanya.",
      })
    }
  })

// Pemetaan kolom City laporan MyRepublic ke area (pelanggan lama)
export const cityMapSchema = z.object({
  id,
  city_name: z.string().trim().min(2, "Tulis nama city seperti di laporan.").max(100, "Nama city terlalu panjang."),
  area_id: z.coerce.number({ error: "Pilih area." }).int().positive("Pilih area."),
})

export const asmSchema = z.object({
  id,
  asm_code: code("Kode ASM"),
  asm_name: text("Nama ASM"),
  bsm_code: optionalCode("Kode BSM"),
  bsm_name: optionalText(),
})

export const materialSchema = z.object({
  id,
  material_code: code("Kode material"),
  name: text("Nama material"),
})

export const planSchema = z.object({
  id,
  name: text("Nama paket"),
  price_before_tax: z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s]/g, ""))
    .refine((v) => v === "" || /^\d{1,9}$/.test(v), "Harga berupa angka rupiah, contoh 115000."),
})

export const planActiveSchema = z.object({ id: z.coerce.number().int().positive(), is_active: z.boolean() })

// Pengaturan angka dibaca oleh setting_int() di database.
export const NUMERIC_SETTINGS: Record<string, { min: number; max: number; unit: string }> = {
  gps_max_accuracy_m: { min: 5, max: 1000, unit: "meter" },
  unmatched_alert_days: { min: 1, max: 365, unit: "hari" },
  stale_device_days: { min: 1, max: 365, unit: "hari" },
  pickup_after_days: { min: 1, max: 365, unit: "hari" },
  ticket_overdue_days: { min: 1, max: 60, unit: "hari" },
  renewal_hold_days: { min: 1, max: 90, unit: "hari" },
}

// Area tempat gudang (stok gudang di tabel "Stok per area" dashboard). Nilai = areas.id.
export const WAREHOUSE_AREA_KEY = "warehouse_area_id"

// Template WhatsApp (kunci berawalan wa_template_): teks bebas dengan variabel {nama}, {paket}, {sales}
export const WA_TEMPLATE_MAX = 1000
export function isTextSetting(key: string): boolean {
  return key.startsWith(WA_TEMPLATE_PREFIX)
}

export const settingSchema = z
  .object({ key: z.string().trim().min(1), value: z.string().trim().min(1, "Nilai wajib diisi.") })
  .superRefine((v, ctx) => {
    if (isTextSetting(v.key)) {
      if (v.value.length > WA_TEMPLATE_MAX) {
        ctx.addIssue({ code: "custom", path: ["value"], message: `Maksimal ${WA_TEMPLATE_MAX} karakter.` })
      }
      const unknown = [...v.value.matchAll(/\{([^{}]*)\}/g)]
        .map((m) => m[1])
        .filter((k) => !["nama", "paket", "sales"].includes(k))
      if (unknown.length) {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message: `Variabel tidak dikenal: {${unknown[0]}}. Pakai {nama}, {paket}, atau {sales}.`,
        })
      }
      return
    }
    if (v.key === WAREHOUSE_AREA_KEY) {
      if (!/^\d+$/.test(v.value)) ctx.addIssue({ code: "custom", path: ["value"], message: "Pilih area gudang." })
      return
    }
    const rule = NUMERIC_SETTINGS[v.key]
    if (!rule) return
    const n = Number(v.value)
    if (!/^\d+$/.test(v.value) || n < rule.min || n > rule.max) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: `Isi angka bulat ${rule.min}–${rule.max} ${rule.unit}.`,
      })
    }
  })

export type AreaInput = z.input<typeof areaSchema>
export type CityMapInput = z.input<typeof cityMapSchema>
export type AsmInput = z.input<typeof asmSchema>
export type MaterialInput = z.input<typeof materialSchema>
export type PlanInput = z.input<typeof planSchema>
export type SettingInput = z.input<typeof settingSchema>
