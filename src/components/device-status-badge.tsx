import { Badge } from "@/components/ui/badge"
import { DEVICE_STATUS_LABEL, DEVICE_STATUS_VARIANT, type DeviceStatus } from "@/lib/device-status"

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return <Badge variant={DEVICE_STATUS_VARIANT[status]}>{DEVICE_STATUS_LABEL[status]}</Badge>
}
