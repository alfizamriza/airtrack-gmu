"use client"

import * as React from "react"
import { Loader2, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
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
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Field, FormMessage } from "@/components/form/field"
import { PasswordInput } from "@/components/form/password-input"
import { SelectField } from "@/components/form/select-field"
import { formToObject, useServerForm } from "@/hooks/use-server-form"
import {
  createAdminSchema,
  createSalesSchema,
  resetPasswordSchema,
  updateSalesSchema,
} from "@/lib/validations/account"
import {
  createAdminAccount,
  createSales,
  deactivateAccount,
  reactivateAccount,
  resetPassword,
  updateSales,
} from "../actions"
import type { AccountRow, RefOption } from "../types"

function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  )
}

function CancelButton() {
  return <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
}

function err(errors: Record<string, string[] | undefined> | undefined, key: string) {
  return errors?.[key]?.[0]
}

// ---------------------------------------------------------------- Tambah sales
export function CreateSalesDialog({
  open,
  onClose,
  areas,
  asms,
  prefill,
}: {
  open: boolean
  onClose: () => void
  areas: RefOption[]
  asms: RefOption[]
  // Dari laporan performa ("Kode tanpa akun" -> Buat akun)
  prefill?: { code: string; name: string }
}) {
  const { submit, errors, message, pending, reset } = useServerForm(createSalesSchema, createSales, {
    onSuccess: onClose,
  })
  const [code, setCode] = React.useState(prefill?.code ?? "")

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
      onOpenChangeComplete={(o) => {
        if (!o) {
          reset()
          setCode("")
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tambah sales</DialogTitle>
          <DialogDescription>
            Sales login dengan kode sales dan password awal ini, lalu wajib menggantinya.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit(formToObject(e.currentTarget))
          }}
        >
          <FormMessage message={message} />
          <Field id="cs-name" label="Nama lengkap" error={err(errors, "full_name")}>
            <Input
              id="cs-name"
              name="full_name"
              autoComplete="off"
              defaultValue={prefill?.name}
              aria-invalid={!!err(errors, "full_name")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="cs-code" label="Kode sales" error={err(errors, "sales_agent_code")}>
              <Input
                id="cs-code"
                name="sales_agent_code"
                inputMode="numeric"
                autoComplete="off"
                className="font-mono tabular-nums"
                placeholder="7000128"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-invalid={!!err(errors, "sales_agent_code")}
              />
            </Field>
            <Field id="cs-phone" label="Nomor HP" error={err(errors, "phone")}>
              <Input
                id="cs-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder="081234567890"
                aria-invalid={!!err(errors, "phone")}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="cs-area" label="Area" error={err(errors, "area_id")}>
              <SelectField id="cs-area" name="area_id" options={areas} placeholder="Pilih area" invalid={!!err(errors, "area_id")} />
            </Field>
            <Field id="cs-asm" label="ASM" error={err(errors, "asm_id")}>
              <SelectField id="cs-asm" name="asm_id" options={asms} placeholder="Pilih ASM" invalid={!!err(errors, "asm_id")} />
            </Field>
          </div>
          <Field
            id="cs-email"
            label="Email (opsional)"
            hint={`Kosongkan untuk memakai ${code.trim() || "<kode_sales>"}@gmu.local`}
            error={err(errors, "email")}
          >
            <Input id="cs-email" name="email" type="email" autoComplete="off" aria-invalid={!!err(errors, "email")} />
          </Field>
          <Field id="cs-password" label="Password awal" hint="Minimal 8 karakter." error={err(errors, "password")}>
            <PasswordInput id="cs-password" name="password" autoComplete="new-password" aria-invalid={!!err(errors, "password")} />
          </Field>
          <DialogFooter>
            <CancelButton />
            <SubmitButton pending={pending}>Simpan</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Tambah admin
export function CreateAdminDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { submit, errors, message, pending, reset } = useServerForm(
    createAdminSchema,
    createAdminAccount,
    { onSuccess: onClose }
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
      onOpenChangeComplete={(o) => {
        if (!o) reset()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tambah admin</DialogTitle>
          <DialogDescription>
            Admin bisa mengelola semua data. Admin baru wajib mengganti password awal saat login.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit(formToObject(e.currentTarget))
          }}
        >
          <FormMessage message={message} />
          <Field id="ca-name" label="Nama lengkap" error={err(errors, "full_name")}>
            <Input id="ca-name" name="full_name" autoComplete="off" aria-invalid={!!err(errors, "full_name")} />
          </Field>
          <Field id="ca-email" label="Email" error={err(errors, "email")}>
            <Input id="ca-email" name="email" type="email" autoComplete="off" aria-invalid={!!err(errors, "email")} />
          </Field>
          <Field id="ca-phone" label="Nomor HP (opsional)" error={err(errors, "phone")}>
            <Input id="ca-phone" name="phone" type="tel" inputMode="tel" autoComplete="off" aria-invalid={!!err(errors, "phone")} />
          </Field>
          <Field id="ca-password" label="Password awal" hint="Minimal 8 karakter." error={err(errors, "password")}>
            <PasswordInput id="ca-password" name="password" autoComplete="new-password" aria-invalid={!!err(errors, "password")} />
          </Field>
          <DialogFooter>
            <CancelButton />
            <SubmitButton pending={pending}>Simpan</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Ubah data sales
export function EditSalesDialog({
  row,
  onClose,
  areas,
  asms,
}: {
  row: AccountRow
  onClose: () => void
  areas: RefOption[]
  asms: RefOption[]
}) {
  const { submit, errors, message, pending } = useServerForm(updateSalesSchema, updateSales, {
    onSuccess: onClose,
  })

  return (
    <Dialog
      defaultOpen
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ubah data sales</DialogTitle>
          <DialogDescription>
            Kode sales <span className="font-mono tabular-nums">{row.sales_agent_code}</span> tidak bisa diubah.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit({ ...formToObject(e.currentTarget), id: row.id })
          }}
        >
          <FormMessage message={message} />
          <Field id="es-name" label="Nama lengkap" error={err(errors, "full_name")}>
            <Input id="es-name" name="full_name" defaultValue={row.full_name} aria-invalid={!!err(errors, "full_name")} />
          </Field>
          <Field id="es-phone" label="Nomor HP" error={err(errors, "phone")}>
            <Input
              id="es-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={row.phone ?? ""}
              aria-invalid={!!err(errors, "phone")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="es-area" label="Area" error={err(errors, "area_id")}>
              <SelectField
                id="es-area"
                name="area_id"
                options={areas}
                defaultValue={row.area_id ? String(row.area_id) : null}
                placeholder="Pilih area"
                invalid={!!err(errors, "area_id")}
              />
            </Field>
            <Field id="es-asm" label="ASM" error={err(errors, "asm_id")}>
              <SelectField
                id="es-asm"
                name="asm_id"
                options={asms}
                defaultValue={row.asm_id ? String(row.asm_id) : null}
                placeholder="Pilih ASM"
                invalid={!!err(errors, "asm_id")}
              />
            </Field>
          </div>
          <DialogFooter>
            <CancelButton />
            <SubmitButton pending={pending}>Simpan</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Reset password
export function ResetPasswordDialog({ row, onClose }: { row: AccountRow; onClose: () => void }) {
  const { submit, errors, message, pending } = useServerForm(resetPasswordSchema, resetPassword, {
    onSuccess: onClose,
  })

  return (
    <Dialog
      defaultOpen
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            Buat password sementara untuk {row.full_name}. Berikan password ini langsung ke orangnya.
            Saat login, ia wajib menggantinya.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit({ ...formToObject(e.currentTarget), id: row.id })
          }}
        >
          <FormMessage message={message} />
          <Field id="rp-password" label="Password sementara" hint="Minimal 8 karakter." error={err(errors, "password")}>
            <PasswordInput id="rp-password" name="password" autoComplete="new-password" aria-invalid={!!err(errors, "password")} />
          </Field>
          <DialogFooter>
            <CancelButton />
            <SubmitButton pending={pending}>Simpan password</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- Nonaktifkan
export function DeactivateDialog({ row, onClose }: { row: AccountRow; onClose: () => void }) {
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<string>()

  function confirm() {
    setMessage(undefined)
    startTransition(async () => {
      const result = await deactivateAccount({ id: row.id })
      if (result.ok) {
        if (result.message) toast.success(result.message)
        onClose()
      } else {
        setMessage(result.message)
      }
    })
  }

  return (
    <AlertDialog
      defaultOpen
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Nonaktifkan {row.full_name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Akun tidak bisa login lagi. Riwayat modem dan penjualannya tetap tersimpan, dan akun bisa
            diaktifkan kembali kapan saja.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {row.role === "sales" && row.modem_dipegang > 0 ? (
          <p className="flex gap-2 rounded-xl bg-warning px-3.5 py-2.5 text-sm text-warning-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Sales ini masih memegang {row.modem_dipegang} modem. Pindahkan atau terima retur dulu.
          </p>
        ) : null}
        <FormMessage message={message} />
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Nonaktifkan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ---------------------------------------------------------------- Aktifkan kembali
export function ReactivateDialog({ row, onClose }: { row: AccountRow; onClose: () => void }) {
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<string>()

  function confirm() {
    setMessage(undefined)
    startTransition(async () => {
      const result = await reactivateAccount({ id: row.id })
      if (result.ok) {
        if (result.message) toast.success(result.message)
        onClose()
      } else {
        setMessage(result.message)
      }
    })
  }

  return (
    <AlertDialog
      defaultOpen
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Aktifkan kembali {row.full_name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Akun bisa login lagi dengan password terakhirnya. Kalau password sudah lupa, reset password
            setelah ini.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormMessage message={message} />
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <Button onClick={confirm} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Aktifkan kembali
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
