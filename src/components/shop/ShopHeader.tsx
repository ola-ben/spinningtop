"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CAREERS_LINK, PHONE_DISPLAY, PHONE_E164, QUOTE_LINK, whatsappLink } from "@/lib/site";
import { WhatsAppIcon } from "@/components/SocialIcon";
import {
  CartIcon,
  ChevronDownIcon,
  CloseIcon,
  HeartIcon,
  HelpIcon,
  MenuIcon,
  PhoneIcon,
  PinIcon,
  UserIcon,
} from "./ShopIcons";
import ShopSearch, { type SearchScope } from "./ShopSearch";
import { useWishlist } from "@/lib/wishlist-store";
import { signOut, useUser } from "@/lib/user-store";
import { OUTLETS, setOutlet, useOutlet } from "@/lib/outlet-store";
import type { Product } from "@/lib/shop-data";

type Props = {
  query: string;
  onQuery: (q: string) => void;
  products: Product[];
  cartCount: number;
  onOpenCart: () => void;
  /** Product pages: search navigates to /shop instead of filtering in place. */
  navigate?: boolean;
  /** Search another catalogue (e.g. services) instead of products. */
  scope?: SearchScope;
};

type MenuName = "account" | "help" | null;

/* Shop-only header (replaces the site header on /shop):
   desktop — ☰ · logo · search · Account · Help · Cart
   mobile  — ☰ · logo · account · cart, with search on its own row. */
export default function ShopHeader({ query, onQuery, products, cartCount, onOpenCart, navigate, scope }: Props) {
  const user = useUser();
  const [openMenu, setOpenMenu] = useState<MenuName>(null);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click or Escape.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  // Lock scroll + hide floating buttons while the side menu is open.
  useEffect(() => {
    if (!drawer) return;
    document.documentElement.style.overflow = "hidden";
    document.body.dataset.menu = "open";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = "";
      delete document.body.dataset.menu;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const toggle = (name: Exclude<MenuName, null>) => setOpenMenu((m) => (m === name ? null : name));

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper shadow-[0_1px_3px_rgba(49,49,49,0.06)]">
        {/* Shop pages: which outlet the customer shops from (delivery fees follow it). */}
        {!scope && <OutletBar />}
        <div
          ref={barRef}
          className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-3 px-4 py-3 sm:px-6 md:flex-nowrap md:gap-x-6"
        >
          {/* Menu + logo */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              aria-expanded={drawer}
              className="-ml-2 hidden h-10 w-10 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-ink/[0.05] md:grid"
            >
              <MenuIcon />
            </button>
            <Link href="/" aria-label="Spinning Top — home">
              <Image
                src="/spinning-top-logo.jpg"
                alt="Spinning Top Drycleaners and Launderers"
                width={1168}
                height={424}
                preload
                className="h-9 w-auto sm:h-11"
              />
            </Link>
          </div>

          {/* Search — own row on mobile, inline from md */}
          <ShopSearch query={query} onQuery={onQuery} products={products} navigate={navigate} scope={scope} />

          {/* Account · Help · Cart */}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:ml-0 md:gap-2">
            <Dropdown
              name="account"
              open={openMenu === "account"}
              onToggle={() => toggle("account")}
              icon={<UserIcon />}
              label={user ? `Hi, ${user.name.split(" ")[0]}` : "Account"}
            >
              <AccountMenu onNavigate={() => toggle("account")} />
            </Dropdown>

            <Dropdown
              name="help"
              open={openMenu === "help"}
              onToggle={() => toggle("help")}
              icon={<HelpIcon />}
              label="Help"
              className="hidden md:block"
            >
              <HelpLinks />
            </Dropdown>

            <WishlistLink />

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
              className="flex cursor-pointer items-center gap-2 rounded-full p-2 text-ink transition-colors hover:text-brand lg:px-3"
            >
              <span className="relative">
                <CartIcon />
                {cartCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-paper">
                    {cartCount}
                  </span>
                )}
              </span>
              <span className="hidden text-[15px] font-semibold lg:inline">Cart</span>
            </button>

            {/* Mobile: menu button on the far right */}
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              aria-expanded={drawer}
              className="-mr-2 grid h-10 w-10 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-ink/[0.05] md:hidden"
            >
              <MenuIcon />
            </button>
          </div>
        </div>
      </header>

      {/* Side menu */}
      <div
        className={`fixed inset-0 z-[100] transition-opacity duration-300 ${
          drawer ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!drawer}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={() => setDrawer(false)}
          className="absolute inset-0 cursor-default bg-ink/40"
        />
        <nav
          aria-label="Main menu"
          className={`absolute inset-y-0 right-0 flex md:left-0 md:right-auto w-[min(20rem,85vw)] flex-col overflow-y-auto bg-paper shadow-2xl transition-transform duration-300 ease-out ${
            drawer ? "translate-x-0" : "translate-x-full md:-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
            <Image src="/spinning-top-logo.jpg" alt="Spinning Top" width={1168} height={424} className="h-9 w-auto" />
            <button
              type="button"
              onClick={() => setDrawer(false)}
              tabIndex={drawer ? 0 : -1}
              aria-label="Close menu"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-ink/[0.05]"
            >
              <CloseIcon />
            </button>
          </div>

          <p className="eyebrow px-5 pb-2 pt-5">Spinning Top</p>
          <ul className="text-[15px]">
            {[
              { href: "/", label: "Home" },
              { href: "/shop", label: "Product shop" },
              { href: "/wishlist", label: "Wishlist" },
              { href: "/services", label: "Care services" },
              { href: "/academy", label: "Training Academy" },
              { href: "/#visit", label: "Visit us" },
            ].map((l) => {
              // Product pages count as "Product shop".
              const current = l.href === "/shop" ? pathname.startsWith("/shop") : pathname === l.href;
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    tabIndex={drawer ? 0 : -1}
                    aria-current={current ? "page" : undefined}
                    onClick={() => setDrawer(false)}
                    className={`block px-5 py-3 transition-colors hover:bg-tint hover:text-brand ${
                      current ? "font-semibold text-brand" : "text-ink"
                    }`}
                  >
                    {l.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href={CAREERS_LINK.href}
                tabIndex={drawer ? 0 : -1}
                onClick={() => setDrawer(false)}
                className="block px-5 py-3 text-ink transition-colors hover:bg-tint hover:text-brand"
              >
                {CAREERS_LINK.label}
              </Link>
            </li>
          </ul>

          <p className="eyebrow mt-4 border-t border-ink/10 px-5 pb-2 pt-5">Need help?</p>
          <div className="px-2 pb-4">
            <HelpLinks tabbable={drawer} onNavigate={() => setDrawer(false)} />
          </div>

          <div className="mt-auto border-t border-ink/10 p-5">
            <Link
              href={QUOTE_LINK}
              onClick={() => setDrawer(false)}
              tabIndex={drawer ? 0 : -1}
              className="block rounded-full bg-brand py-3 text-center text-sm font-bold text-paper transition-colors hover:bg-brand-deep"
            >
              Request a quote
            </Link>
          </div>
        </nav>
      </div>
    </>
  );
}

/** Account dropdown: Sign in / Create account, or the signed-in customer's links. */
function AccountMenu({ onNavigate }: { onNavigate: () => void }) {
  const user = useUser();
  const item = "block rounded-lg px-3 py-2 text-sm text-ink transition-colors hover:bg-tint hover:text-brand";

  if (!user) {
    return (
      <>
        <p className="font-display text-sm font-semibold text-ink">Welcome to Spinning Top</p>
        <p className="mt-1 text-xs leading-relaxed text-ink/60">Sign in to see your orders and saved details.</p>
        <Link
          href="/login"
          onClick={onNavigate}
          className="mt-4 flex w-full items-center justify-center rounded-full bg-brand py-2.5 text-sm font-bold text-paper transition-colors hover:bg-brand-deep"
        >
          Sign in
        </Link>
        <Link
          href="/login"
          onClick={onNavigate}
          className="mt-2 flex w-full items-center justify-center rounded-full border border-ink/15 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-ink/35"
        >
          Create account
        </Link>
      </>
    );
  }

  return (
    <>
      <p className="truncate font-display text-sm font-semibold text-ink">Hi, {user.name.split(" ")[0]}</p>
      <p className="truncate text-xs text-ink/55">{user.email}</p>
      <ul className="-mx-3 mt-3 border-t border-ink/10 pt-2">
        <li>
          <Link href="/account" onClick={onNavigate} className={item}>
            My account
          </Link>
        </li>
        <li>
          <Link href="/account/orders" onClick={onNavigate} className={item}>
            Orders
          </Link>
        </li>
        <li>
          <Link href="/account/wishlist" onClick={onNavigate} className={item}>
            Wishlist
          </Link>
        </li>
        <li>
          <button
            type="button"
            onClick={() => {
              signOut();
              onNavigate();
            }}
            className={`${item} w-full cursor-pointer text-left text-red-600 hover:bg-red-50 hover:text-red-700`}
          >
            Sign out
          </button>
        </li>
      </ul>
    </>
  );
}

function Dropdown({
  name,
  open,
  onToggle,
  icon,
  label,
  className = "",
  children,
}: {
  name: string;
  open: boolean;
  onToggle: () => void;
  icon: ReactNode;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const panelId = `shop-${name}-menu`;
  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        className={`flex cursor-pointer items-center gap-2 rounded-full p-2 transition-colors hover:text-brand lg:px-3 ${
          open ? "text-brand" : "text-ink"
        }`}
      >
        {icon}
        <span className="hidden text-[15px] font-semibold lg:inline">{label}</span>
        <ChevronDownIcon className={`hidden h-4 w-4 transition-transform lg:block ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-10 mt-2 w-72 border border-ink/10 bg-paper p-5 shadow-xl shadow-ink/10"
        >
          {children}
        </div>
      )}
    </div>
  );
}

function HelpLinks({ tabbable = true, onNavigate }: { tabbable?: boolean; onNavigate?: () => void }) {
  const row =
    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink transition-colors hover:bg-tint hover:text-brand";
  const tab = tabbable ? 0 : -1;
  return (
    <ul className="-mx-2 flex flex-col">
      <li>
        <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" tabIndex={tab} className={row}>
          <WhatsAppIcon className="h-5 w-5 text-[#25D366]" />
          Chat on WhatsApp
        </a>
      </li>
      <li>
        <a href={`tel:${PHONE_E164}`} tabIndex={tab} className={row}>
          <PhoneIcon className="h-5 w-5 text-ink/50" />
          Call {PHONE_DISPLAY}
        </a>
      </li>
      <li>
        <Link href="/#visit" tabIndex={tab} onClick={onNavigate} className={row}>
          <PinIcon className="h-5 w-5 text-ink/50" />
          Visit our outlets
        </Link>
      </li>
      <li>
        <Link href="/#how" tabIndex={tab} onClick={onNavigate} className={row}>
          <HelpIcon className="h-5 w-5 text-ink/50" />
          How it works
        </Link>
      </li>
    </ul>
  );
}

/** ♡ Wishlist link with a count of saved products. */
function WishlistLink() {
  const count = useWishlist().length;
  return (
    <Link
      href="/wishlist"
      aria-label={`Wishlist, ${count} saved`}
      className="flex items-center gap-2 rounded-full p-2 text-ink transition-colors hover:text-brand lg:px-3"
    >
      <span className="relative">
        <HeartIcon />
        {count > 0 && (
          <span className="absolute -right-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-paper">
            {count}
          </span>
        )}
      </span>
      <span className="hidden text-[15px] font-semibold lg:inline">Wishlist</span>
    </Link>
  );
}

/** Thin bar: "Shopping from Oluyole ▾" — delivery fees at checkout depend on it. */
function OutletBar() {
  const outlet = useOutlet();
  return (
    <div className="border-b border-ink/10 bg-tint">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-1.5 text-xs sm:px-6">
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
        <label htmlFor="shop-outlet" className="text-ink/65">
          Shopping from
        </label>
        <select
          id="shop-outlet"
          value={outlet}
          onChange={(e) => setOutlet(e.target.value)}
          className="cursor-pointer rounded-md border border-ink/15 bg-paper px-2 py-1 text-xs font-semibold text-ink outline-none focus:border-brand"
        >
          {OUTLETS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <span className="hidden text-ink/50 sm:inline">· Delivery fees depend on the outlet you choose.</span>
      </div>
    </div>
  );
}
