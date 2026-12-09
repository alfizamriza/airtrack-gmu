"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import type { z } from "zod"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import { formToObject, useServerForm } from "@/hooks/use-server-form"
import type { ActionResult } from "@/lib/action-result"

export type FieldConfig = {
  name: string
  label: string
  hint?: string
  placeholder?: string
  mono?: boolean
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  // Disusun berdampingan di layar lebar
  half?: boolean
  // Diisi = tampil sebagai pilihan (select), bukan input teks
  options?: Option[]
}

// Dialog tambah/ubah generik untuk tabel master (F-03, F-04)
export function EntityDialog<S extends z.ZodType>({
  title,
  description,
  fields,
  schema,
  action,
  initial,
  id,
  onClose,
}: {
  title: string
  description?: string
  fields: FieldConfig[]
  schema: S
  action: (input: z.input<S>) => Promise<ActionResult>
  initial?: Record<string, string>
  id?: number
  onClose: () => void
}) {
  const { submit, errors, message, pending } = useServerForm(schema, action, { onSuccess: onClose })

  return (
    <Dialog
      defaultOpen
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            const values = formToObject(e.currentTarget)
            submit(id ? { ...values, id } : values)
          }}
        >
          <div className="sm:col-span-2">
            <FormMessage message={message} />
          </div>
          {fields.map((f, i) => {
            const fid = `md-${f.name}`
            const error = errors?.[f.name]?.[0]
            return (
              <Field
                key={f.name}
                id={fid}
                label={f.label}
                hint={f.hint}
                error={error}
                className={f.half ? undefined : "sm:col-span-2"}
              >
                {f.options ? (
                  <SelectField
                    id={fid}
                    name={f.name}
                    options={f.options}
                    defaultValue={initial?.[f.name] ?? null}
                    placeholder={f.placeholder}
                    invalid={!!error}
                  />
                ) : (
                  <Input
                    id={fid}
                    name={f.name}
                    defaultValue={initial?.[f.name] ?? ""}
                    placeholder={f.placeholder}
                    inputMode={f.inputMode}
                    autoComplete="off"
                    autoFocus={i === 0}
                    className={cn(f.mono && "font-mono tabular-nums")}
                    aria-invalid={!!error}
                  />
                )}
              </Field>
            )
          })}
          <DialogFooter className="sm:col-span-2">
            <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
