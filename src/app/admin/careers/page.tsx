import CareersScreen from "@/components/admin/CareersScreen";

export const metadata = { title: "Careers" };

/* CV submissions from /careers, loaded live from Supabase in the browser. */
export default function CareersAdminPage() {
  return <CareersScreen />;
}
