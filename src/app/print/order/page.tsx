import { Suspense } from "react";
import OrderDocument from "@/components/print/OrderDocument";

export const metadata = { title: "Receipt / invoice" };

/* /print/order/?id=ST-1234&doc=receipt|invoice&paper=a4|80mm */
export default function PrintOrderPage() {
  return (
    <Suspense fallback={null}>
      <OrderDocument />
    </Suspense>
  );
}
