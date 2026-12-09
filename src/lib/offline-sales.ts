"use client"

import * as React from "react"
import type { SellInput } from "@/lib/validations/sale"

// F-23 opsi (a): penjualan yang gagal terkirim karena tidak ada sinyal disimpan di
// IndexedDB HP beserta foto (Blob), lalu dikirim otomatis saat online.
// Berisi data pribadi pelanggan: dihapus setelah terkirim atau lewat tombol Hapus.

export type QueuedPhoto = { path: string | null; blob: Blob | null }
export type QueuedStep = "sn" | "location" | "photo" | "other"

export type QueuedSale = {
  id: string
  userId: string
  createdAt: number
  sn: string
  input: Omit<SellInput, "photo_house_path" | "photo_device_path">
  photos: { house: QueuedPhoto; device: QueuedPhoto }
  // menunggu: dikirim otomatis saat online; gagal: ditolak server, perlu tindakan sales
  status: "menunggu" | "gagal"
  message?: string
  step?: QueuedStep
  fieldErrors?: Record<string, string>
}

const DB_NAME = "mora-offline"
const STORE = "sales"
const EVENT = "mora-offline-queue"

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB tidak tersedia"))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" }).createIndex("userId", "userId")
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error("IndexedDB gagal dibuka"))
  })
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = run(t.objectStore(STORE))
      t.oncomplete = () => resolve(req.result)
      t.onerror = () => reject(t.error ?? new Error("IndexedDB gagal"))
      t.onabort = () => reject(t.error ?? new Error("IndexedDB dibatalkan"))
    })
  } finally {
    db.close()
  }
}

function notify() {
  window.dispatchEvent(new Event(EVENT))
}

export async function putQueuedSale(sale: QueuedSale): Promise<void> {
  await tx("readwrite", (s) => s.put(sale))
  notify()
}

export async function deleteQueuedSale(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id))
  notify()
}

export async function listQueuedSales(userId: string): Promise<QueuedSale[]> {
  const rows = await tx<QueuedSale[]>("readonly", (s) => s.index("userId").getAll(userId))
  return rows.sort((a, b) => a.createdAt - b.createdAt)
}

// Minta sinkron sekarang (tombol "Kirim sekarang")
export const SYNC_REQUEST_EVENT = "mora-offline-sync"
export function requestSync() {
  window.dispatchEvent(new Event(SYNC_REQUEST_EVENT))
}

// Daftar antrean milik user ini, diperbarui saat antrean berubah (tab ini atau tab lain lewat fokus)
export function useQueuedSales(userId: string): QueuedSale[] {
  const [items, setItems] = React.useState<QueuedSale[]>([])
  React.useEffect(() => {
    let alive = true
    const load = () => {
      listQueuedSales(userId)
        .then((rows) => {
          if (alive) setItems(rows)
        })
        .catch(() => {
          if (alive) setItems([])
        })
    }
    load()
    window.addEventListener(EVENT, load)
    window.addEventListener("focus", load)
    return () => {
      alive = false
      window.removeEventListener(EVENT, load)
      window.removeEventListener("focus", load)
    }
  }, [userId])
  return items
}
