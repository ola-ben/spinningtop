/**
 * Landing-page imagery — Spinning Top brand illustrations (Nov 2026).
 *
 * Originals are in /public/images/photos/spin*.png; the site uses web-sized
 * JPG copies (1600px wide) named home-*.jpg so the page loads quickly.
 * To change one:
 *   1. Add a landscape image (~1600px wide) to /public/images/photos/.
 *   2. Point `src` below at it.
 *   3. Update `alt` to describe what is actually in the image.
 * Setting `src` to null shows a placeholder frame with the `shot` brief.
 */
export type SiteImage = {
  src: string | null;
  alt: string;
  /** What this slot should show (brief for future photos). */
  shot: string;
  /** Credit, if the image is not Spinning Top's own. */
  credit?: string;
};

export const IMAGES = {
  hero: {
    src: "/images/illustrations/hero-spin.svg",
    alt: "Illustration of clothes spinning in a washing drum, surrounded by a shirt on a hanger, a sneaker, a thread spool, a spray bottle and folded laundry",
    shot: "The Oluyole outlet: machines, counter or staff at work",
  },
  pillarServices: {
    src: "/images/services/staff-wet-dry-cleaning.jpg",
    alt: "A Spinning Top dry cleaning technician in a blue uniform hanging a freshly cleaned suit on a rail of shirts and native wear",
    shot: "Freshly finished garments on a rail",
  },
  pillarShop: {
    src: "/images/photos/product-shop-staff.jpg",
    alt: "A smiling Spinning Top shop assistant in a blue polo presenting detergent, powder, fabric softener and stain remover at the shop counter",
    shot: "Laundry & hygiene products on a shelf, labels readable",
  },
  pillarAcademy: {
    src: "/images/photos/training-academy-class.jpg",
    alt: "A Spinning Top Academy instructor in a blue polo demonstrating shirt pressing to three trainees taking notes",
    shot: "Trainer demonstrating a technique to learners",
  },
  services: {
    src: "/images/illustrations/everyday-care.svg",
    alt: "Illustration of fresh laundry drying on a clothesline, with a basket of folded clothes and a small plant",
    shot: "Staff member inspecting or pressing a garment",
  },
  shop: {
    src: "/images/photos/home-folded-laundry.jpg",
    alt: "Illustration of stacks of clean, folded laundry in front of washing machines",
    shot: "Close-up of a product pack in use",
  },
  academy: {
    src: "/images/photos/home-workshop.jpg",
    alt: "Illustration of a Spinning Top tailor sewing at a machine in a bright workshop, with garments on display",
    shot: "Learners in hands-on practice, with safety equipment",
  },
  corporate: {
    src: "/images/illustrations/corporate-care.svg",
    alt: "Illustration of a delivery van, a trolley of folded linen and wrapped linen packs outside office and hotel buildings, with a service plan clipboard",
    shot: "Folded linen packed and ready for collection",
  },
} satisfies Record<string, SiteImage>;
