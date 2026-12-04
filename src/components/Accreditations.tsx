import Image from "next/image";

/* "Certified by" / "Member of" badges — home page strip and footer.
   Logos: public/images/badges/ (web-sized copies of the bodies' own logos). */

export const ACCREDITATIONS = [
  {
    label: "Certified by",
    name: "CleanAce Foundation & Fabricare Institute",
    logo: { src: "/images/badges/cleanace-institute.png", width: 640, height: 170 },
  },
  {
    label: "Member of",
    name: "Fabricare Professionals and Drycleaners Association (FPDA)",
    logo: { src: "/images/badges/fpda.png", width: 640, height: 197 },
  },
] as const;

/** Home page: a quiet trust strip under the hero. */
export function AccreditationStrip() {
  return (
    <section aria-label="Certifications and memberships" className="border-y border-ink/10 bg-paper">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:gap-14">
        <div className="lg:w-64 lg:shrink-0">
          <p className="eyebrow">Certified &amp; affiliated</p>
          <p className="mt-3 text-sm leading-relaxed text-ink/60">Trained to professional fabric-care standards, and part of Nigeria&rsquo;s drycleaning community.</p>
        </div>
        <ul className="grid flex-1 gap-6 sm:grid-cols-2 sm:gap-8">
          {ACCREDITATIONS.map((a) => (
            <li key={a.name} className="flex flex-col gap-4 rounded-2xl border border-ink/10 p-5 sm:p-6">
              <Image src={a.logo.src} alt={a.name} width={a.logo.width} height={a.logo.height} className="h-14 w-auto self-start object-contain sm:h-16" />
              <p className="text-sm text-ink/70">
                <span className="font-semibold text-ink">{a.label}</span> {a.name}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Footer: smaller logos with one line each. */
export function AccreditationFooter() {
  return (
    <div className="flex flex-col gap-5 border-t border-ink/10 py-8 sm:flex-row sm:items-center sm:gap-10">
      {ACCREDITATIONS.map((a) => (
        <div key={a.name} className="flex items-center gap-4">
          <Image src={a.logo.src} alt={a.name} width={a.logo.width} height={a.logo.height} className="h-10 w-auto shrink-0 object-contain" />
          <p className="max-w-[15rem] text-xs leading-snug text-ink/60">
            <span className="font-semibold text-ink/80">{a.label}</span> {a.name}
          </p>
        </div>
      ))}
    </div>
  );
}
