"use client"

import * as React from "react"
import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { BrandMark } from "@/components/brand"
import { AdminNav, type AdminNavBadges } from "./admin-nav"

export function AdminMobileNav({ badges }: { badges?: AdminNavBadges }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Buka menu" />}>
        <Menu />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-6 bg-card p-4">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <BrandMark className="px-2 pt-1" />
        <AdminNav onNavigate={() => setOpen(false)} badges={badges} />
      </SheetContent>
    </Sheet>
  )
}
