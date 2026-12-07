"use client"

import * as React from "react"
import { ArrowUpRight, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/form/field"
import { PasswordInput } from "@/components/form/password-input"
import { loginSchema } from "@/lib/validations/auth"
import { fieldErrorsOf, initialFormState, type FormState } from "@/lib/form-state"
import { login } from "./actions"

export function LoginForm() {
  const [state, formAction, pending] = React.useActionState(login, initialFormState)
  const [clientErrors, setClientErrors] = React.useState<FormState["fieldErrors"]>()

  const errors = clientErrors ?? state.fieldErrors

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget)
    const parsed = loginSchema.safeParse({
      identifier: fd.get("identifier"),
      password: fd.get("password"),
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
        id="identifier"
        label="Kode sales atau email"
        error={errors?.identifier?.[0]}
      >
        <Input
          id="identifier"
          name="identifier"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Contoh: 7000128"
          aria-invalid={!!errors?.identifier}
          aria-describedby={errors?.identifier ? "identifier-error" : undefined}
          autoFocus
        />
      </Field>

      <Field id="password" label="Password" error={errors?.password?.[0]}>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          aria-invalid={!!errors?.password}
          aria-describedby={errors?.password ? "password-error" : undefined}
        />
      </Field>

      <Button type="submit" disabled={pending} className="h-12 w-full md:h-11">
        {pending ? <Loader2 className="animate-spin" /> : null}
        Masuk
        {!pending && <ArrowUpRight data-icon="inline-end" />}
      </Button>
    </form>
  )
}
