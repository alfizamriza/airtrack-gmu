import { cache } from "react"
import { createClient } from "@/lib/supabase/server"

// Satu query per request walau badge dirender di menu desktop dan menu HP
const countOpenIssues = cache(async () => {
  const supabase = await createClient()
  const { count } = await supabase
    .from("recon_issues")
    .select("id", { count: "exact", head: true })
    .eq("status", "terbuka")
  return count ?? 0
})

// Jumlah pengecualian terbuka di menu Rekonsiliasi. Membaca sesi: render di dalam <Suspense>.
export async function ReconOpenBadge() {
  const n = await countOpenIssues()
  if (n === 0) return null
  return (
    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-warning px-2 text-[13px] font-medium text-warning-foreground tabular-nums">
      <span className="sr-only">, </span>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> terbuka</span>
    </span>
  )
}
