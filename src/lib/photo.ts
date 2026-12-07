// Foto lapangan: kompres di perangkat lalu unggah ke bucket privat field-photos.
// Hanya dipakai di Client Component (butuh File, canvas, dan sesi browser).
import { createClient } from "@/lib/supabase/client"

export const PHOTO_BUCKET = "field-photos"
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

// Path wajib diawali id user (policy storage "upload foto ke folder sendiri").
// prefix contoh: "rusak-323961966677", "rumah", "modem".
export async function uploadFieldPhoto(file: File, userId: string, prefix: string): Promise<string> {
  const safePrefix = prefix.replace(/[^A-Za-z0-9-]/g, "").slice(0, 60) || "foto"
  const path = `${userId}/${safePrefix}-${crypto.randomUUID()}.jpg`
  const supabase = createClient()
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, file, { contentType: "image/jpeg", upsert: false })
  if (error) throw new Error("Foto gagal diunggah. Periksa sinyal, lalu coba lagi.")
  return path
}

export function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
