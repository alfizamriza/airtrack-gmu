import { z } from "zod"
import { TEAM_IMPORT_MAX } from "@/lib/team-import"

const PHONE_PATTERN = /^(\+62|62|0)8\d{7,12}$/

const name = z.string().trim().min(2, "Nama minimal 2 karakter.").max(100, "Nama terlalu panjang.")

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => PHONE_PATTERN.test(v), "Nomor HP tidak valid. Contoh: 081234567890.")

const optionalPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || PHONE_PATTERN.test(v), "Nomor HP tidak valid. Contoh: 081234567890.")

const salesCode = z
  .string()
  .trim()
  .regex(/^\d{4,12}$/, "Kode sales berupa angka, contoh 7000128.")

const refId = (label: string) =>
  z.coerce
    .number({ error: `Pilih ${label}.` })
    .int()
    .positive(`Pilih ${label}.`)

export const passwordField = z.string().min(8, "Password minimal 8 karakter.").max(72, "Password terlalu panjang.")

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, "Format email tidak valid.")

export const createSalesSchema = z.object({
  full_name: name,
  sales_agent_code: salesCode,
  phone,
  area_id: refId("area"),
  asm_id: refId("ASM"),
  email: optionalEmail,
  password: passwordField,
})

export const createAdminSchema = z.object({
  full_name: name,
  email: z.string().trim().toLowerCase().pipe(z.email("Format email tidak valid.")),
  phone: optionalPhone,
  password: passwordField,
})

export const updateSalesSchema = z.object({
  id: z.uuid(),
  full_name: name,
  phone: optionalPhone,
  area_id: refId("area"),
  asm_id: refId("ASM"),
})

export const resetPasswordSchema = z.object({
  id: z.uuid(),
  password: passwordField,
})

export const accountIdSchema = z.object({ id: z.uuid() })

// Impor tim dari Excel: satu password awal (dibuat server) untuk semua akun
export const teamImportSchema = z.object({
  rows: z
    .array(
      z.object({
        full_name: name,
        area_id: refId("area"),
        sales_agent_code: z.union([z.literal(""), salesCode]),
      })
    )
    .min(1, "Pilih minimal satu orang.")
    .max(TEAM_IMPORT_MAX, `Maksimal ${TEAM_IMPORT_MAX} orang sekali impor.`)
    .superRefine((rows, ctx) => {
      const codes = rows.map((r) => r.sales_agent_code).filter(Boolean)
      if (new Set(codes).size !== codes.length) {
        ctx.addIssue({ code: "custom", message: "Ada kode sales yang dipakai dua kali." })
      }
    }),
})

export type CreateSalesInput = z.input<typeof createSalesSchema>
export type CreateAdminInput = z.input<typeof createAdminSchema>
export type UpdateSalesInput = z.input<typeof updateSalesSchema>
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>
export type TeamImportInput = z.input<typeof teamImportSchema>
