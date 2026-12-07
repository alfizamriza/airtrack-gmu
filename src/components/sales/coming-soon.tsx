import { Hammer } from "lucide-react"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"

// Placeholder menu sales yang dibuat di tahap berikutnya
export function SalesComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
      <div className="flex flex-col items-start gap-3 rounded-3xl border border-border bg-card p-5">
        <span className="flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
          <Hammer className="size-5" />
        </span>
        <p className="font-medium text-ink">Segera hadir</p>
        <p className="text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}
