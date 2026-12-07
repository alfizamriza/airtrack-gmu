import { z } from "zod"
import { AuthError } from "@/lib/errors"

// Hasil standar server action yang dipanggil langsung dari client (bukan lewat <form action>)
export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; message?: string; fieldErrors?: Record<string, string[] | undefined> }

export function fromZodError(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_")
    ;(fieldErrors[key] ??= []).push(issue.message)
  }
  return { ok: false, message: "Periksa lagi isian yang ditandai.", fieldErrors }
}

export function fromUnknownError(error: unknown): ActionResult<never> {
  if (error instanceof AuthError) return { ok: false, message: error.message }
  console.error(error)
  return { ok: false, message: "Terjadi kesalahan di server. Coba lagi beberapa saat." }
}
