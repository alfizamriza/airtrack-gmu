"use server"

import { revalidatePath } from "next/cache"
import type { PostgrestError } from "@supabase/supabase-js"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import {
  areaSchema,
  asmSchema,
  cityMapSchema,
  materialSchema,
  planActiveSchema,
  planSchema,
  settingSchema,
  WAREHOUSE_AREA_KEY,
  type AreaInput,
  type AsmInput,
  type CityMapInput,
  type MaterialInput,
  type PlanInput,
  type SettingInput,
} from "@/lib/validations/master"

const PATH = "/admin/master"

// 23505 = unique_violation
function dbError(error: PostgrestError, uniqueField: string, uniqueMessage: string): ActionResult {
  if (error.code === "23505") return { ok: false, fieldErrors: { [uniqueField]: [uniqueMessage] } }
  return { ok: false, message: "Data gagal disimpan. Coba lagi." }
}

function nullIfEmpty(v: string) {
  return v === "" ? null : v
}

// F-03: area
export async function saveArea(input: AreaInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = areaSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, name, center_lat, center_lng } = parsed.data
    const row = {
      name,
      center_lat: center_lat === "" ? null : Number(center_lat),
      center_lng: center_lng === "" ? null : Number(center_lng),
    }
    const supabase = await createClient()
    const { error } = id
      ? await supabase.from("areas").update(row).eq("id", id)
      : await supabase.from("areas").insert(row)
    if (error) return dbError(error, "name", `Area "${name}" sudah ada.`)
    revalidatePath(PATH)
    return { ok: true, message: id ? "Area disimpan." : `Area ${name} ditambahkan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Pemetaan City laporan -> area (dipakai saat membuat pelanggan lama)
export async function saveCityMap(input: CityMapInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = cityMapSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, city_name, area_id } = parsed.data
    const supabase = await createClient()
    const { error } = id
      ? await supabase.from("city_area_map").update({ city_name, area_id }).eq("id", id)
      : await supabase.from("city_area_map").insert({ city_name, area_id })
    if (error) {
      if (error.code === "23503") return { ok: false, fieldErrors: { area_id: ["Area tidak ditemukan."] } }
      return dbError(error, "city_name", `City "${city_name}" sudah dipetakan.`)
    }
    revalidatePath(PATH)
    return { ok: true, message: id ? "Pemetaan disimpan." : `${city_name} dipetakan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-03: ASM/BSM
export async function saveAsm(input: AsmInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = asmSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, ...v } = parsed.data
    const row = {
      asm_code: v.asm_code,
      asm_name: v.asm_name,
      bsm_code: nullIfEmpty(v.bsm_code),
      bsm_name: nullIfEmpty(v.bsm_name),
    }
    const supabase = await createClient()
    const { error } = id
      ? await supabase.from("asms").update(row).eq("id", id)
      : await supabase.from("asms").insert(row)
    if (error) return dbError(error, "asm_code", `Kode ASM ${v.asm_code} sudah terdaftar.`)
    revalidatePath(PATH)
    return { ok: true, message: id ? "ASM disimpan." : `ASM ${v.asm_name} ditambahkan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-04: material
export async function saveMaterial(input: MaterialInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = materialSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, ...row } = parsed.data
    const supabase = await createClient()
    const { error } = id
      ? await supabase.from("materials").update(row).eq("id", id)
      : await supabase.from("materials").insert(row)
    if (error) return dbError(error, "material_code", `Kode material ${row.material_code} sudah terdaftar.`)
    revalidatePath(PATH)
    return { ok: true, message: id ? "Material disimpan." : `Material ${row.name} ditambahkan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-04: paket
export async function savePlan(input: PlanInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = planSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, name, price_before_tax } = parsed.data
    const row = { name, price_before_tax: price_before_tax === "" ? null : Number(price_before_tax) }
    const supabase = await createClient()
    const { error } = id
      ? await supabase.from("plans").update(row).eq("id", id)
      : await supabase.from("plans").insert(row)
    if (error) return dbError(error, "name", `Paket "${name}" sudah ada.`)
    revalidatePath(PATH)
    return { ok: true, message: id ? "Paket disimpan." : `Paket ${name} ditambahkan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-04: paket tidak dihapus, cukup dinonaktifkan
export async function setPlanActive(input: { id: number; is_active: boolean }): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = planActiveSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    const { error } = await supabase.from("plans").update({ is_active: parsed.data.is_active }).eq("id", parsed.data.id)
    if (error) return { ok: false, message: "Status paket gagal diubah. Coba lagi." }
    revalidatePath(PATH)
    return {
      ok: true,
      message: parsed.data.is_active
        ? "Paket diaktifkan."
        : "Paket dinonaktifkan. Tidak muncul lagi di form penjualan.",
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Pengaturan: hanya mengubah nilai kunci yang sudah ada
export async function saveSetting(input: SettingInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = settingSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    if (parsed.data.key === WAREHOUSE_AREA_KEY) {
      const { data: area } = await supabase.from("areas").select("id").eq("id", Number(parsed.data.value)).maybeSingle()
      if (!area) return { ok: false, fieldErrors: { value: ["Area tidak ditemukan. Muat ulang halaman."] } }
    }
    const { data, error } = await supabase
      .from("app_settings")
      .update({ value: parsed.data.value })
      .eq("key", parsed.data.key)
      .select("key")
    if (error) return { ok: false, message: "Pengaturan gagal disimpan. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Pengaturan tidak ditemukan. Muat ulang halaman." }
    revalidatePath(PATH)
    return { ok: true, message: "Pengaturan disimpan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
