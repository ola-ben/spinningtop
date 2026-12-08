import Link from "next/link";
import type { ReactNode } from "react";
import { Card, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Admin guide" };

/* Admin → Admin guide: what every screen is for and how to use it.
   Plain reading page — open to everyone on the team. */

type Section = { id: string; title: string; href?: string; who?: string; body: ReactNode };

const P = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed text-ink/70">{children}</p>;
const Steps = ({ items }: { items: ReactNode[] }) => (
  <ol className="ml-5 list-decimal space-y-1.5 text-sm leading-relaxed text-ink/70 marker:font-semibold marker:text-brand">
    {items.map((it, i) => (
      <li key={i}>{it}</li>
    ))}
  </ol>
);
const Points = ({ items }: { items: ReactNode[] }) => (
  <ul className="ml-5 list-disc space-y-1.5 text-sm leading-relaxed text-ink/70 marker:text-brand/60">
    {items.map((it, i) => (
      <li key={i}>{it}</li>
    ))}
  </ul>
);
const Tip = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl bg-brand/[0.05] px-3.5 py-2.5 text-sm leading-relaxed text-ink/75">
    <strong className="font-semibold text-brand">Tip: </strong>
    {children}
  </p>
);
const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-ink">{children}</strong>;

const SECTIONS: { group: string; items: Section[] }[] = [
  {
    group: "Getting started",
    items: [
      {
        id: "basics",
        title: "How the admin works",
        body: (
          <>
            <P>
              Everything you change here is saved online and shows on the website <B>straight away</B> — products, prices, coupons, courses and the
              switches in Settings. You never need to upload the website again for these.
            </P>
            <Points
              items={[
                <>The menu on the left only shows the screens your role is allowed to use. If something is missing, ask the Owner to tick it in Team &amp; roles.</>,
                <>
                  <B>Search</B> (top bar, or press <B>Ctrl + K</B> or <B>/</B>): type an order number, a name, a phone number, an email or a product. Pick a result to open it — orders and bookings open straight on the record.
                </>,
                <>On a phone, the bar at the bottom has Home, Orders, Sale, Search and Menu.</>,
                <>Messages in the top-right corner confirm what just happened, with an icon for the kind of message (a tick when saved, a bin when deleted, a red warning when something didn&rsquo;t work). Hover over one to keep it on screen.</>,
                <>Team members are kept out of the customer side: signing in as staff always brings you back here.</>,
              ]}
            />
          </>
        ),
      },
      {
        id: "notifications",
        title: "Notifications (the bell)",
        body: (
          <>
            <P>The bell at the top turns on alerts for <B>this device</B> — new orders, bookings, job applications and Academy enquiries.</P>
            <Steps items={["Click the bell.", "Click “Enable notifications” and allow them when the browser asks.", "Do this once on every phone or computer that should get alerts."]} />
            <Tip>Emails for new orders, bookings, CVs and Academy enquiries also go to the business email address.</Tip>
          </>
        ),
      },
      {
        id: "dashboard",
        title: "Dashboard",
        href: "/admin",
        body: <P>A quick look at today: sales (if your role can see sales), orders waiting to be confirmed, customers, stock, and the latest orders.</P>,
      },
    ],
  },
  {
    group: "Store",
    items: [
      {
        id: "pos",
        title: "Point of sale",
        href: "/admin/pos",
        who: "Orders → Update status",
        body: (
          <>
            <P>For walk-in customers at the front desk. Each sale is saved as a <B>paid</B> order and shows in Orders and Reports.</P>
            <Steps
              items={[
                "Pick products from the Products tab and/or services from the Services tab.",
                "Add the customer's name and phone (so they show in Customers).",
                "Type a coupon code if they have one — the discount is taken off products/services only.",
                "Choose how they paid and complete the sale. Print the receipt if needed.",
              ]}
            />
          </>
        ),
      },
      {
        id: "price-list",
        title: "Price list",
        href: "/admin/price-list",
        body: <P>The services the front desk sells, with prices. Each one appears as a button on the Point of sale “Services” tab. Add, edit or remove items here.</P>,
      },
      {
        id: "products",
        title: "Products",
        href: "/admin/products",
        who: "Products → View / Add & edit / Delete",
        body: (
          <>
            <P>The items sold in the online shop.</P>
            <Steps
              items={[
                "Click “Add product”, fill in the name, price, category and description.",
                "Upload a photo — big phone photos are shrunk automatically.",
                "Add sizes (e.g. 1 litre / 5 litres) if it comes in more than one size, each with its own price.",
                "Save as a draft to hide it, or publish it to show it in the shop.",
              ]}
            />
            <Tip>Mark a product “out of stock” instead of deleting it — customers see it but can&rsquo;t order it.</Tip>
          </>
        ),
      },
      {
        id: "orders",
        title: "Orders & bookings",
        href: "/admin/orders",
        who: "Orders → View, Update, Cancel, Mark paid",
        body: (
          <>
            <P>
              Two tabs: <B>Orders</B> (shop orders and front-desk sales) and <B>Bookings</B> (service requests from the booking form). A red number shows what&rsquo;s new since you last looked.
            </P>
            <Points
              items={[
                <>Order steps: Received → Processing → Ready for pickup / Out for delivery → Delivered. The customer gets an email at each step.</>,
                <>Booking steps: New → Contacted → Quoted → Scheduled → In progress → Completed.</>,
                <>“Mark paid” is for orders paid at pickup, on delivery or by transfer. Paystack payments are marked paid automatically.</>,
                <>If a booking shows a coupon, take that discount off the quote you give the customer.</>,
                <>Open an order to print a receipt or invoice.</>,
              ]}
            />
          </>
        ),
      },
      {
        id: "reports",
        title: "Reports",
        href: "/admin/reports",
        who: "Dashboard → See sales totals",
        body: <P>Sales for a chosen period — online orders and walk-in sales together, with discounts from coupons. Use “Export CSV” to open the figures in Excel or Google Sheets.</P>,
      },
      {
        id: "delivery",
        title: "Delivery",
        href: "/admin/delivery",
        who: "Delivery → Manage areas & prices",
        body: <P>The areas customers can choose at checkout, with a delivery fee from each outlet. Leave a fee blank if that outlet doesn&rsquo;t deliver to that area. Coupons never reduce the delivery fee.</P>,
      },
      {
        id: "coupons",
        title: "Coupons",
        href: "/admin/coupons",
        who: "Settings → Shop on/off, coupons & settings",
        body: (
          <>
            <P>Discount codes customers type at checkout, on the booking form, or that you type at the Point of sale.</P>
            <Steps
              items={[
                "Enter a code (e.g. SPIN10), choose percent or a fixed naira amount, and what it applies to: products, services or both.",
                "Optional rules: minimum spend, start and end dates, how many times it can be used, once per customer.",
                "Switch it on. It works on the website straight away; switch it off to stop it at once.",
              ]}
            />
            <Tip>No start date = works from now. No end date = never expires until you switch it off.</Tip>
          </>
        ),
      },
      {
        id: "customers",
        title: "Customers",
        href: "/admin/customers",
        who: "Customers → View",
        body: <P>Everyone who has an account, guests who sent a booking, and walk-in customers from the front desk (matched by phone number). Newest first.</P>,
      },
      {
        id: "reviews",
        title: "Reviews",
        href: "/admin/reviews",
        who: "Reviews → View, publish & hide",
        body: <P>Customer reviews wait here until you publish them. Only published reviews show on product pages. Hide one at any time.</P>,
      },
    ],
  },
  {
    group: "Business",
    items: [
      {
        id: "services",
        title: "Services",
        href: "/admin/services",
        who: "Services → View / Add & edit / Delete",
        body: <P>The care services shown on the website (laundry, dry cleaning, tailoring and so on). Edit the text, photo and starting prices, or turn a service off if you&rsquo;re not offering it right now.</P>,
      },
      {
        id: "academy",
        title: "Training Academy",
        href: "/admin/academy",
        who: "Academy → View courses & enquiries / Add, edit & publish courses",
        body: (
          <>
            <P>The courses on the website&rsquo;s <B>/academy</B> page, and the enquiries people send about them.</P>
            <Steps
              items={[
                <>Click <B>+ New course</B>. Fill in the title, short line, about, what they&rsquo;ll learn (one point per line), category, level, fee, duration and next intake.</>,
                <>Upload a photo. Paste a Telegram, YouTube or WhatsApp link if the course has one — the card then shows a play button.</>,
                <>Tick <B>Published</B> (or use the switch in the list) to show it on the website. Drafts are only visible to the team.</>,
                <>Turn the whole page on with the <B>Academy page</B> switch at the top (same as Settings → Training Academy). Off, or no published courses = “Coming soon”.</>,
              ]}
            />
            <P>
              <B>Enquiries:</B> each one arrives by email and push alert. Set its status (New → Contacted → Enrolled / Not interested), reply on WhatsApp in one click, and use <B>Export CSV</B> for a spreadsheet.
            </P>
            <Tip>Use “View” next to a published course to copy a direct link to it — great for sharing on WhatsApp and social media.</Tip>
          </>
        ),
      },
      {
        id: "careers",
        title: "Careers",
        href: "/admin/careers",
        who: "Customers → View",
        body: <P>CVs sent from the Careers page. Download a CV, set the status (New, Reviewed, Shortlisted, Not suitable), or delete it once you&rsquo;re done.</P>,
      },
    ],
  },
  {
    group: "General",
    items: [
      {
        id: "team",
        title: "Team & roles",
        href: "/admin/team",
        who: "Owner only",
        body: (
          <>
            <P>Give your workers their own sign-in, with only the screens they need.</P>
            <Steps
              items={[
                "Create a role (e.g. Front desk) and tick what it can do.",
                "Invite a worker by email and choose their role. They sign in with that email.",
                "Change a role or remove someone at any time — it takes effect immediately.",
              ]}
            />
          </>
        ),
      },
      {
        id: "settings",
        title: "Settings",
        href: "/admin/settings",
        who: "Settings → Shop on/off, coupons & settings",
        body: (
          <>
            <P>The switches in the <B>Store</B> box change the website at once:</P>
            <Points
              items={[
                <><B>Online shop</B> — show products on /shop, or “Coming soon”.</>,
                <><B>Cart orders via WhatsApp</B> — an “Order on WhatsApp” button in the cart.</>,
                <><B>Online payment</B> — on: Paystack at checkout. Off: customers pay at pickup or on delivery, and you mark orders paid.</>,
                <><B>Wishlist</B> — the ♡ save-for-later button and Wishlist pages.</>,
                <><B>Training Academy</B> — /academy shows your published courses, or “Coming soon”.</>,
                <><B>Maintenance mode</B> (Danger zone) — the whole website shows “We&rsquo;ll be back soon”. The admin keeps working.</>,
              ]}
            />
            <Tip>The Business details, Social links, SEO and Notifications boxes on that page are for reference only — they don&rsquo;t save yet. Ask your web developer to change those.</Tip>
          </>
        ),
      },
      {
        id: "profile",
        title: "My profile",
        href: "/admin/profile",
        body: <P>Your own name and sign-in settings. Sign out from the menu when you use a shared computer.</P>,
      },
    ],
  },
];

export default function AdminGuidePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Admin guide" description="What each screen is for and how to use it. Everything here is live — changes show on the website straight away." />

      <div className="grid gap-6 lg:grid-cols-[15rem_1fr] lg:items-start">
        <nav aria-label="Guide contents" className="rounded-2xl border border-ink/10 bg-paper p-4 lg:sticky lg:top-20">
          {SECTIONS.map((g) => (
            <div key={g.group} className="mb-3 last:mb-0">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-ink/45">{g.group}</p>
              <ul className="mt-1">
                {g.items.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="block rounded-lg px-2 py-1.5 text-sm text-ink/75 hover:bg-brand/[0.06] hover:text-brand">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-6">
          {SECTIONS.map((g) => (
            <section key={g.group} aria-label={g.group} className="flex flex-col gap-4">
              <h2 className="font-display text-lg font-semibold text-ink">{g.group}</h2>
              {g.items.map((s) => (
                <div key={s.id} id={s.id} className="scroll-mt-24">
                  <Card title={s.title} description={s.who ? `Needs: ${s.who}` : undefined}>
                    <div className="flex flex-col gap-3">
                      {s.body}
                      {s.href && (
                        <Link href={s.href} className="w-fit text-sm font-semibold text-brand hover:underline">
                          Open {s.title} →
                        </Link>
                      )}
                    </div>
                  </Card>
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
