import type { Metadata } from "next";
import AcademyPage from "@/components/academy/AcademyPage";

/* Courses come live from Admin → Academy. Admin → Settings → "Training Academy"
   switches the page between the courses and "Coming soon" (no new upload). */
export const metadata: Metadata = {
  title: "Training Academy",
  description:
    "Practical courses in fabric care, dry cleaning, stain removal, laundry business, safety, digital and AI skills from Spinning Top Drycleaners & Launderers.",
  alternates: { canonical: "/academy" },
};

export default function Page() {
  return <AcademyPage />;
}
