import { z } from "zod"

// Validasi ulang di server untuk baris yang sudah dinormalkan parseReport() di browser
const code = z.string().max(60).nullable()
const text = z.string().max(300).nullable()
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
const int = z.number().int().min(-2147483648).max(2147483647).nullable()

export const periodField = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Pilih bulan laporan.")

export const subscriptionRowSchema = z.object({
  fab_no: z.string().min(1, "FAB No. kosong").max(60),
  subscription_id: code,
  order_id: code,
  work_order_number: code,
  customer_name_masked: text,
  order_date: date,
  order_type: text,
  order_status: text,
  plan: text,
  sales_agent_code: code,
  sales_agent_name: text,
  asm_code: code,
  bsm_code: code,
  site_name: text,
  city: text,
  delivery_status: text,
  delivery_type: text,
  service_activation_date: date,
  activation_date: date,
  sn_cpe: code.transform((v) => (v ? v.replace(/\s+/g, "").toUpperCase() : v)),
  imsi: code,
  msisdn: code,
})

export const billingRowSchema = z.object({
  month_label: text,
  service_status: text,
  invoice_amount: int,
  invoice_status: text,
  payment_amount: int,
  payment_method: text,
  cpe_status: text,
  revenue_before_tax: int,
})

// Satu potongan simpan: maksimal 500 baris supaya di bawah batas body server action (1 MB)
export const IMPORT_CHUNK = 500

export const importChunkSchema = z.object({
  batch_id: z.number().int().positive(),
  period: periodField,
  rows: z
    .array(z.object({ sub: subscriptionRowSchema, bill: billingRowSchema }))
    .min(1)
    .max(IMPORT_CHUNK),
})

export const startImportSchema = z.object({
  file_name: z.string().trim().min(1).max(200),
  period: periodField,
})

export const previewSchema = z.object({
  period: periodField,
  fabs: z.array(z.string().min(1).max(60)).max(1000),
})

export type ImportChunkInput = z.input<typeof importChunkSchema>
