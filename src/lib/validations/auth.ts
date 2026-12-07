import { z } from "zod"

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Isi kode sales atau email."),
  password: z.string().min(1, "Isi password."),
})

export const changePasswordSchema = z
  .object({
    password: z.string().min(8, "Password minimal 8 karakter."),
    confirm: z.string().min(1, "Ulangi password baru."),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Konfirmasi tidak sama dengan password baru.",
  })

// Kode sales MyRepublic: angka saja (contoh 7000128)
export const SALES_CODE_PATTERN = /^\d+$/
