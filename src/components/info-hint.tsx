"use client"

import { Popover } from "@base-ui/react/popover"
import { Info } from "lucide-react"

// Penjelasan singkat di samping label. Dibuka dengan klik/ketuk atau hover (bukan hanya hover),
// supaya tetap bisa dibaca di layar sentuh dan lewat keyboard.
export function InfoHint({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        aria-label={`Penjelasan: ${label}`}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-primary-strong focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <Info className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={6} className="isolate z-50">
          <Popover.Popup className="max-w-72 rounded-xl border border-border bg-popover px-3 py-2 text-[13px] leading-snug font-normal text-popover-foreground shadow-md outline-none data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
