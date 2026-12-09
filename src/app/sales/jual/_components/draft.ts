"use client"

import * as React from "react"

// Draf form jual di localStorage HP. Berisi data pribadi pelanggan:
// dihapus setelah sell_device berhasil, lewat tombol "Buang draf", atau saat kedaluwarsa.
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000

export type Customer = {
  customer_name: string
  customer_phone: string
  nik_last4: string
  address: string
  village: string
  area_id: string
  plan_id: string
  ownership_type: "sewa" | "beli"
  sale_channel: "act" | "agen"
  agent_name: string
}

export type Location = { lat: number; lng: number; accuracy: number | null; manual: boolean }

export type WizardStep = 1 | 2 | 3 | 4

export type Draft = {
  v: 1
  sn: string
  material: string | null
  step: WizardStep
  customer: Customer
  location: Location | null
  photoPaths: { house: string | null; device: string | null }
  savedAt: number
}

export const EMPTY_CUSTOMER: Customer = {
  customer_name: "",
  customer_phone: "",
  nik_last4: "",
  address: "",
  village: "",
  area_id: "",
  plan_id: "",
  ownership_type: "sewa",
  sale_channel: "act",
  agent_name: "",
}

const EVENT = "mora-jual-draft"

export function draftKey(userId: string) {
  return `mora-jual-draft:${userId}`
}

export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null
  try {
    const d = JSON.parse(raw) as Draft
    return d && d.v === 1 && typeof d.sn === "string" ? d : null
  } catch {
    return null
  }
}

export function writeDraft(userId: string, draft: Draft) {
  try {
    localStorage.setItem(draftKey(userId), JSON.stringify(draft))
    window.dispatchEvent(new Event(EVENT))
  } catch {
    // Penyimpanan penuh / mode privat: form tetap jalan tanpa draf
  }
}

export function clearDraft(userId: string) {
  try {
    localStorage.removeItem(draftKey(userId))
  } catch {
    // abaikan
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener("storage", cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener("storage", cb)
  }
}

// String draf mentah (server: null). Dibaca tanpa useEffect supaya tidak ada hydration mismatch.
export function useStoredDraft(userId: string): string | null {
  return React.useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(draftKey(userId))
      } catch {
        return null
      }
    },
    () => null
  )
}
