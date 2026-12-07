import { requireProfile } from "@/lib/auth"

// Membaca sesi: harus dirender di dalam <Suspense>
export async function AdminUser() {
  const profile = await requireProfile("admin")
  return (
    <span className="flex min-w-0 flex-col items-end leading-tight">
      <span className="truncate text-sm font-medium text-ink">{profile.full_name}</span>
      <span className="text-[13px] text-muted-foreground">Admin</span>
    </span>
  )
}
