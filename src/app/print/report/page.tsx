import { Suspense } from "react";
import ReportDocument from "@/components/print/ReportDocument";

export const metadata = { title: "Sales report" };

/* /print/report/?p=7d | 30d | 2026-11 */
export default function PrintReportPage() {
  return (
    <Suspense fallback={null}>
      <ReportDocument />
    </Suspense>
  );
}
