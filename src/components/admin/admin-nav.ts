import type { AdminIconName } from "./AdminIcons";

export type NavItem = { href: string; label: string; icon: AdminIconName; hint?: string };

/* Every admin screen, grouped. Screens a worker's role doesn't include are hidden
   (see routeAccess in src/lib/admin-auth.ts). Used by the sidebar, the phone menu
   and the search box. */
export const ADMIN_NAV: { group: string; items: NavItem[] }[] = [
  { group: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", hint: "Today at a glance" }] },
  {
    group: "Sell",
    items: [
      { href: "/admin/orders", label: "Orders", icon: "orders", hint: "Shop orders, sales and bookings" },
      { href: "/admin/pos", label: "Point of sale", icon: "pos", hint: "Ring up a walk-in sale" },
      { href: "/admin/price-list", label: "Price list", icon: "tag", hint: "Front-desk service prices" },
      { href: "/admin/coupons", label: "Coupons", icon: "vouchers", hint: "Discount codes" },
      { href: "/admin/delivery", label: "Delivery", icon: "delivery", hint: "Areas and delivery fees" },
      { href: "/admin/reports", label: "Reports", icon: "reports", hint: "Sales and CSV export" },
    ],
  },
  {
    group: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: "products", hint: "Items in the online shop" },
      { href: "/admin/services", label: "Services", icon: "services", hint: "Care services on the website" },
      { href: "/admin/academy", label: "Academy", icon: "academy", hint: "Courses and enquiries" },
    ],
  },
  {
    group: "People",
    items: [
      { href: "/admin/customers", label: "Customers", icon: "customers", hint: "Accounts, guests and walk-ins" },
      { href: "/admin/reviews", label: "Reviews", icon: "reviews", hint: "Publish or hide reviews" },
      { href: "/admin/careers", label: "Careers", icon: "briefcase", hint: "Job applications and CVs" },
      { href: "/admin/team", label: "Team & roles", icon: "team", hint: "Workers and what they can do" },
    ],
  },
  {
    group: "Setup",
    items: [
      { href: "/admin/settings", label: "Settings", icon: "settings", hint: "Store switches and maintenance" },
      { href: "/admin/guide", label: "Admin guide", icon: "book", hint: "How each screen works" },
    ],
  },
];

export const isActive = (pathname: string, href: string) => {
  const p = pathname.replace(/\/$/, "") || "/";
  return href === "/admin" ? p === "/admin" : p === href || p.startsWith(`${href}/`);
};
