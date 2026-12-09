"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Pencil, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import { formToObject, useServerForm } from "@/hooks/use-server-form"
import { agentRecruitSchema } from "@/lib/validations/agent"
import { saveAgentRecruit } from "../actions"

export type RecruitValue = {
  id: number
  agent_name: string
  agent_phone: string
  area_id: number | null
  note: string | null
}

// Catat calon agen baru, atau ubah calon yang belum diverifikasi
export function RecruitDialog({
  areas,
  defaultAreaId,
  recruit,
}: {
  areas: Option[]
  defaultAreaId: number | null
  recruit?: RecruitValue
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const options = React.useMemo(
    () => ({
      onSuccess: () => {
        setOpen(false)
        router.refresh()
      },
    }),
    [router]
  )
  const { submit, errors, message, pending, reset } = useServerForm(agentRecruitSchema, saveAgentRecruit, options)
  const fid = recruit ? `ar-${recruit.id}` : "ar-new"
  const areaId = recruit ? recruit.area_id : defaultAreaId

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return
        if (!o) reset()
        setOpen(o)
      }}
    >
      {recruit ? (
        <DialogTrigger render={<Button size="sm" variant="outline" />}>
          <Pencil /> Ubah
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button size="lg" className="w-full" />}>
          <UserPlus /> Catat calon agen
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{recruit ? "Ubah data calon agen" : "Catat calon agen"}</DialogTitle>
          <DialogDescription>
            Agen dihitung di laporan performa setelah diverifikasi admin, pada tanggal verifikasi.
          </DialogDescription>
        </DialogHeader>
        <form
          id={fid}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            const v = formToObject(e.currentTarget)
            submit({ ...v, id: recruit?.id })
          }}
          className="flex flex-col gap-4"
        >
          <Field id={`${fid}-name`} label="Nama agen/mitra" error={errors?.agent_name?.[0]}>
            <Input
              id={`${fid}-name`}
              name="agent_name"
              defaultValue={recruit?.agent_name}
              maxLength={100}
              autoComplete="off"
              autoCapitalize="words"
              aria-invalid={!!errors?.agent_name}
            />
          </Field>
          <Field id={`${fid}-phone`} label="Nomor HP/WA" hint="Contoh: 081234567890." error={errors?.agent_phone?.[0]}>
            <Input
              id={`${fid}-phone`}
              name="agent_phone"
              defaultValue={recruit?.agent_phone}
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              aria-invalid={!!errors?.agent_phone}
            />
          </Field>
          <Field id={`${fid}-area`} label="Area" error={errors?.area_id?.[0]}>
            <SelectField
              id={`${fid}-area`}
              name="area_id"
              options={areas}
              defaultValue={areaId != null ? String(areaId) : null}
              placeholder="Pilih area"
              invalid={!!errors?.area_id}
            />
          </Field>
          <Field
            id={`${fid}-note`}
            label="Catatan (opsional)"
            hint="Contoh: warung kelontong dekat simpang, siap jual 5 modem per bulan."
            error={errors?.note?.[0]}
          >
            <Textarea
              id={`${fid}-note`}
              name="note"
              rows={3}
              maxLength={300}
              defaultValue={recruit?.note ?? ""}
              aria-invalid={!!errors?.note}
            />
          </Field>
          <FormMessage message={message} />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="submit" form={fid} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
