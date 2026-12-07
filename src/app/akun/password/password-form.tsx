"use client"

import * as React from "react"
import { ArrowUpRight, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/form/field"
import { PasswordInput } from "@/components/form/password-input"
import { changePasswordSchema } from "@/lib/validations/auth"
import { fieldErrorsOf, initialFormState, type FormState } from "@/lib/form-state"
import { changePassword } from "./actions"

export function PasswordForm() {
  const [state, formAction, pending] = React.useActionState(changePassword, initialFormState)
  const [clientErrors, setClientErrors] = React.useState<FormState["fieldErrors"]>()
  const errors = clientErrors ?? state.fieldErrors

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget)
    const parsed = changePasswordSchema.safeParse({
      password: fd.get("password"),
      confirm: fd.get("confirm"),
    })
    if (!parsed.success) {
      e.preventDefault()
      setClientErrors(fieldErrorsOf(parsed.error))
      return
    }
    setClientErrors(undefined)
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <FormMessage message={state.message} />

      <Field
        id="password"
        label="Password baru"
        hint="Minimal 8 karakter."
        error={errors?.password?.[0]}
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          aria-invalid={!!errors?.password}
          aria-describedby={errors?.password ? "password-error" : "password-hint"}
          autoFocus
        />
      </Field>

      <Field id="confirm" label="Ulangi password baru" error={errors?.confirm?.[0]}>
        <PasswordInput
          id="confirm"
          name="confirm"
          autoComplete="new-password"
          aria-invalid={!!errors?.confirm}
          aria-describedby={errors?.confirm ? "confirm-error" : undefined}
        />
      </Field>

      <Button type="submit" disabled={pending} className="h-12 w-full md:h-11">
        {pending ? <Loader2 className="animate-spin" /> : null}
        Simpan password
        {!pending && <ArrowUpRight data-icon="inline-end" />}
      </Button>
    </form>
  )
}
