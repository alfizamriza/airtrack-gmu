import { z } from "zod"

const id = z.coerce.number().int().positive().optional()
const text = (label: string, max = 100) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`)
const code = (label: string) =>
  z.string().trim().regex(/^\d{3,20}$/, `${label} berupa angka.`)
const optionalCode = (label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{3,20}$/.test(v), `${label} berupa angka.`)
const optionalText = (max = 100) => z.string().trim().max(max, "Terlalu panjang.")

export const areaSchema = z.object({ id, name: text("Nama area") })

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

// Semua pengaturan yang ada saat ini dibaca sebagai angka oleh setting_int() di database.
export const NUMERIC_SETTINGS: Record<string, { min: number; max: number; unit: string }> = {
  gps_max_accuracy_m: { min: 5, max: 1000, unit: "meter" },
  unmatched_alert_days: { min: 1, max: 365, unit: "hari" },
  stale_device_days: { min: 1, max: 365, unit: "hari" },
  pickup_after_days: { min: 1, max: 365, unit: "hari" },
}

export const settingSchema = z
  .object({ key: z.string().trim().min(1), value: z.string().trim().min(1, "Nilai wajib diisi.") })
  .superRefine((v, ctx) => {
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
export type AsmInput = z.input<typeof asmSchema>
export type MaterialInput = z.input<typeof materialSchema>
export type PlanInput = z.input<typeof planSchema>
export type SettingInput = z.input<typeof settingSchema>
