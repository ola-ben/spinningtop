import PriceListScreen from "@/components/admin/PriceListScreen";

export const metadata = { title: "Price list" };

/* Fixed-price services for the front desk till (supabase/pos.sql → service_prices). */
export default function PriceListPage() {
  return <PriceListScreen />;
}
