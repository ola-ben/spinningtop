import type { Metadata } from "next";

/* Printable documents (receipts, invoices, reports) — no site header/footer, not indexed. */
export const metadata: Metadata = {
  title: { default: "Print", template: "%s | Spinning Top" },
  robots: { index: false, follow: false },
};

export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return children;
}
