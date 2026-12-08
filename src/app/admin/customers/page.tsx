import { Suspense } from "react";
import { CustomersFromUrl } from "@/components/admin/CustomersScreen";

export const metadata = { title: "Customers" };

/* Website customers, loaded live from Supabase in the browser. */
export default function CustomersPage() {
  return (
    <Suspense fallback={null}>
      <CustomersFromUrl />
    </Suspense>
  );
}
