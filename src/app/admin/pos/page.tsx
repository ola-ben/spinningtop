import PosScreen from "@/components/admin/PosScreen";

export const metadata = { title: "Point of sale" };

/* Front desk till: walk-in sales saved as paid orders (supabase/pos.sql). */
export default function PosPage() {
  return <PosScreen />;
}
