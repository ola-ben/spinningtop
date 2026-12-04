import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CareersForm from "@/components/CareersForm";

export const metadata: Metadata = {
  title: "Careers",
  description: "Work with Spinning Top Drycleaners & Launderers in Ibadan. Send us your details and CV.",
  alternates: { canonical: "/careers" },
};

/* /careers — CV submission (supabase/careers.sql). Applications appear in Admin → Careers. */
export default function CareersPage() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        {/* Banner: team photo under a brand-blue wash */}
        <section className="relative isolate overflow-hidden bg-brand">
          <Image
            src="/images/photos/corporate-meeting.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-10 object-cover opacity-25 mix-blend-luminosity"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-brand via-brand/85 to-brand/60" aria-hidden="true" />
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
            <h1 className="font-display text-4xl font-bold tracking-tight text-paper sm:text-6xl">Careers</h1>
            <nav aria-label="Breadcrumb" className="mt-4 flex items-center gap-2 text-sm font-semibold">
              <Link href="/" className="text-paper/65 transition-colors hover:text-paper">
                Spinning Top
              </Link>
              <span className="text-paper/50" aria-hidden="true">
                ›
              </span>
              <span className="text-paper">Careers</span>
            </nav>
          </div>
        </section>

        {/* Form */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="grid gap-12 lg:grid-cols-[1fr_20rem] lg:gap-16">
            <div className="max-w-3xl">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">CV Submission</h2>
              <p className="mt-3 text-ink/65">Do you want to work with us? Please fill in your details.</p>
              <CareersForm />
            </div>

            <aside className="h-fit rounded-2xl bg-tint p-6 lg:sticky lg:top-28">
              <p className="eyebrow">Working at Spinning Top</p>
              <ul className="mt-4 flex flex-col gap-3 text-sm text-ink/75">
                <li>• Hands-on work in garment and home care</li>
                <li>• Training from our own Academy</li>
                <li>• Outlets in Oluyole and Dominion University, Ibadan</li>
              </ul>
              <p className="mt-5 text-xs leading-relaxed text-ink/55">
                We read every application. If your experience matches an opening, we&rsquo;ll contact you by phone or email.
              </p>
            </aside>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
