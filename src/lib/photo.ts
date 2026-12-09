// Foto lapangan: kompres di perangkat lalu unggah ke bucket privat field-photos.
// Hanya dipakai di Client Component (butuh File, canvas, dan sesi browser).
import { createClient } from "@/lib/supabase/client"

import { PHOTO_BUCKET } from "@/lib/photo-bucket"

export { PHOTO_BUCKET }
// NF-09: sekitar 300 KB per foto
const MAX_SIZE_MB = 0.3
const MAX_DIMENSION = 1600

export async function compressPhoto(file: File): Promise<File> {
  const { default: imageCompression } = await import("browser-image-compression")
  const out = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_DIMENSION,
    useWebWorker: true,
    fileType: "image/jpeg",
    initialQuality: 0.8,
  })
  return new File([out], "foto.jpg", { type: "image/jpeg" })
}

// Pengaman kedua: foto yang lolos tanpa dikompres (lebih dari ~300 KB atau bukan JPEG)
// dikompres dulu sebelum diunggah. Foto dari PhotoInput sudah kecil, jadi dilewati.
export async function ensureCompressed(file: File): Promise<File> {
  const limit = MAX_SIZE_MB * 1024 * 1024 * 1.1
  return file.size <= limit && file.type === "image/jpeg" ? file : compressPhoto(file)
}

// Path wajib diawali id user (policy storage "upload foto ke folder sendiri").
// prefix contoh: "rusak-323961966677", "rumah", "modem".
export async function uploadFieldPhoto(file: File, userId: string, prefix: string): Promise<string> {
  const safePrefix = prefix.replace(/[^A-Za-z0-9-]/g, "").slice(0, 60) || "foto"
  const path = `${userId}/${safePrefix}-${crypto.randomUUID()}.jpg`
  const supabase = createClient()
  const small = await ensureCompressed(file)
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, small, { contentType: "image/jpeg", upsert: false })
  if (error) {
    // Tanpa respons HTTP (fetch gagal) = masalah sinyal; form jual bisa menyimpannya ke antrean offline
    const network =
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      error.name === "StorageUnknownError" ||
      /fetch|network/i.test(error.message)
    throw new PhotoUploadError("Foto gagal diunggah. Periksa sinyal, lalu coba lagi.", network)
  }
  return path
}

export class PhotoUploadError extends Error {
  constructor(
    message: string,
    readonly network: boolean
  ) {
    super(message)
    this.name = "PhotoUploadError"
  }
}

// Error karena tidak ada sinyal: unggah foto gagal tanpa respons, atau server action tidak terkirim
export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true
  if (e instanceof PhotoUploadError) return e.network
  return e instanceof TypeError && /fetch|network|load failed/i.test(e.message)
}

export function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
