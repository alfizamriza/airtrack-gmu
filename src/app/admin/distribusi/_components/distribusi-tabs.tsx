"use client"

import * as React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PanelActiveProvider } from "./panel-active"
import type { DistribusiTab } from "./types"

function Count({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-warning px-1.5 text-xs font-semibold text-warning-foreground tabular-nums">
      {n}
    </span>
  )
}

// Tab disimpan di ?tab= tanpa navigasi (replaceState), supaya refresh/tautan tetap membuka tab yang sama
export function DistribusiTabs({
  initialTab,
  returCount,
  transferCount,
  handover,
  retur,
  transfer,
}: {
  initialTab: DistribusiTab
  returCount: number
  transferCount: number
  handover: React.ReactNode
  retur: React.ReactNode
  transfer: React.ReactNode
}) {
  const [tab, setTab] = React.useState<DistribusiTab>(initialTab)

  function change(value: DistribusiTab) {
    setTab(value)
    const url = new URL(window.location.href)
    if (value === "serah") url.searchParams.delete("tab")
    else url.searchParams.set("tab", value)
    window.history.replaceState(null, "", url)
  }

  return (
    <Tabs value={tab} onValueChange={(v) => change(v as DistribusiTab)} className="gap-4 md:gap-6">
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <TabsList>
          <TabsTrigger value="serah">Serah terima</TabsTrigger>
          <TabsTrigger value="retur">
            Retur <Count n={returCount} />
          </TabsTrigger>
          <TabsTrigger value="transfer">
            Transfer <Count n={transferCount} />
          </TabsTrigger>
        </TabsList>
      </div>
      {/* keepMounted: daftar scan serah terima tidak hilang saat pindah tab */}
      <TabsContent value="serah" keepMounted className="data-hidden:hidden">
        <PanelActiveProvider value={tab === "serah"}>{handover}</PanelActiveProvider>
      </TabsContent>
      <TabsContent value="retur" keepMounted className="data-hidden:hidden">
        <PanelActiveProvider value={tab === "retur"}>{retur}</PanelActiveProvider>
      </TabsContent>
      <TabsContent value="transfer" keepMounted className="data-hidden:hidden">
        <PanelActiveProvider value={tab === "transfer"}>{transfer}</PanelActiveProvider>
      </TabsContent>
    </Tabs>
  )
}
