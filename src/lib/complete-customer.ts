import "server-only"
import type { createClient } from "@/lib/supabase/server"
import type { CompleteCustomerInitial } from "@/components/customer/complete-customer-form"

const DEFAULT_MAX_ACCURACY = 50

type Supabase = Awaited<ReturnType<typeof createClient>>

// Data awal form "Lengkapi data" pelanggan lama + batas akurasi GPS (sama dengan form jual).
// RLS membatasi sales ke pelanggannya; null = tidak ada / bukan legacy / dibatalkan.
export async function loadCompleteCustomer(
  supabase: Supabase,
  id: number
): Promise<{ initial: CompleteCustomerInitial; salesId: string | null; maxAccuracy: number } | null> {
  const [saleRes, settingRes] = await Promise.all([
    supabase
      .from("field_sales")
      .select(
        "id, sales_id, customer_name, customer_phone, address, village, lat, lng, photo_house_path, photo_device_path, is_legacy, sale_status"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("app_settings").select("value").eq("key", "gps_max_accuracy_m").maybeSingle(),
  ])
  const fs = saleRes.data
  if (!fs || !fs.is_legacy || fs.sale_status !== "aktif") return null
  const parsedMax = Number.parseInt(settingRes.data?.value ?? "", 10)
  return {
    salesId: fs.sales_id,
    maxAccuracy: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : DEFAULT_MAX_ACCURACY,
    initial: {
      id: fs.id,
      customer_name: fs.customer_name,
      customer_phone: fs.customer_phone,
      address: fs.address,
      village: fs.village,
      hasLocation: fs.lat != null && fs.lng != null,
      hasHousePhoto: !!fs.photo_house_path,
      hasDevicePhoto: !!fs.photo_device_path,
    },
  }
}
