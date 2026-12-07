import CouponsScreen from "@/components/admin/CouponsScreen";

export const metadata = { title: "Coupons" };

/* Discount codes, managed live from Supabase (supabase/coupons.sql). */
export default function CouponsPage() {
  return <CouponsScreen />;
}
