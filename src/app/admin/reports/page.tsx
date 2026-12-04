import ReportsScreen from "@/components/admin/ReportsScreen";

export const metadata = { title: "Reports" };

/* Sales reports: 7 / 30 days or by month, online vs walk-in, CSV and PDF. */
export default function ReportsPage() {
  return <ReportsScreen />;
}
