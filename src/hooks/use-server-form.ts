"use client"

import * as React from "react"
import { toast } from "sonner"
import type { z } from "zod"
import type { ActionResult } from "@/lib/action-result"

type FieldErrors = Record<string, string[] | undefined>

// Validasi zod di client, lalu panggil server action (yang memvalidasi ulang).
export function useServerForm<S extends z.ZodType, R = undefined>(
  schema: S,
  action: (input: z.input<S>) => Promise<ActionResult<R>>,
  options: { onSuccess?: (result: Extract<ActionResult<R>, { ok: true }>) => void } = {}
) {
  const [errors, setErrors] = React.useState<FieldErrors>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  const submit = React.useCallback(
    (input: unknown) => {
      setMessage(undefined)
      const parsed = schema.safeParse(input)
      if (!parsed.success) {
        const fe: Record<string, string[]> = {}
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "_")
          ;(fe[key] ??= []).push(issue.message)
        }
        setErrors(fe)
        return
      }
      setErrors(undefined)
      startTransition(async () => {
        const result = await action(input as z.input<S>)
        if (result.ok) {
          if (result.message) toast.success(result.message)
          options.onSuccess?.(result)
        } else {
          setErrors(result.fieldErrors)
          setMessage(result.message)
        }
      })
    },
    [schema, action, options]
  )

  const reset = React.useCallback(() => {
    setErrors(undefined)
    setMessage(undefined)
  }, [])

  return { submit, errors, message, pending, reset }
}

// Ambil isi form sebagai objek string
export function formToObject(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {}
  new FormData(form).forEach((v, k) => {
    if (typeof v === "string") out[k] = v
  })
  return out
}
