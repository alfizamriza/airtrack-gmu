import { LogOut } from "lucide-react"
import { cn } from "cn"
import { logout } from "@/app/actions/auth"
import { Button } from "@/components/ui/button"

export function LogoutButton({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  return (
    <form action={logout} className={className}>
      <Button
        type="submit"
        variant="outline"
        size={compact ? "icon" : "default"}
        aria-label={compact ? "Keluar" : undefined}
        className={cn(!compact && "gap-2")}
      >
        <LogOut />
        {!compact && "Keluar"}
      </Button>
    </form>
  )
}
