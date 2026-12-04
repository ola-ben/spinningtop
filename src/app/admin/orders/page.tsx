import { Suspense } from "react";
import OrdersTabs from "@/components/admin/OrdersTabs";
import Link from "next/link";
import { PageHeader, btn } from "@/components/admin/ui";

export const metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Orders"
        description="Product orders from the shop, walk-in sales from the front desk, and service bookings — newest first."
        actions={
          <Link href="/admin/pos" className={btn.primary}>
            + Record offline sale
          </Link>
        }
      />
      <Suspense fallback={null}>
        <OrdersTabs />
      </Suspense>
    </div>
  );
}
