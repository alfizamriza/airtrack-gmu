import type { z } from "zod"

// Bentuk hasil server action untuk form dengan useActionState
export type FormState = {
  ok?: boolean
  message?: string
  fieldErrors?: Record<string, string[] | undefined>
}

export const initialFormState: FormState = {}

export function fieldErrorsOf(error: z.ZodError): FormState["fieldErrors"] {
  const out: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_")
    ;(out[key] ??= []).push(issue.message)
  }
  return out
}
