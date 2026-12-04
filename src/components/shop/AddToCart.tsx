"use client";

import Link from "next/link";
import { cartKey, setQty, useCart } from "@/lib/cart-store";
import type { Product } from "@/lib/shop-data";
import { Stepper } from "./CartDrawer";
import { CartIcon } from "./ShopIcons";

/**
 * Add to cart → turns into a − qty + stepper once added.
 * Products with sizes: on the product page pass the chosen `option` (size);
 * on cards (no option) the button links to the product page to choose one.
 */
export default function AddToCart({ product, size = "md", option }: { product: Product; size?: "sm" | "md"; option?: string }) {
  const cart = useCart();
  const sized = (product.sizes?.length ?? 0) > 0;
  const key = cartKey(product.id, sized ? option : undefined);
  const qty = sized && !option ? 0 : (cart[key] ?? 0);
  // Card buttons (sm) are compact and lighter; page buttons stay bold.
  const pad = size === "sm" ? "gap-1.5 py-2 text-xs font-semibold" : "gap-2 py-3.5 text-sm font-bold";
  const primary = `flex w-full cursor-pointer items-center justify-center rounded-full bg-brand text-paper shadow-md shadow-brand/15 transition-colors hover:bg-brand-deep ${pad}`;

  if (!product.inStock) {
    return (
      <button type="button" disabled className={`w-full cursor-not-allowed rounded-full bg-ink/10 text-ink/45 ${pad}`}>
        Out of stock
      </button>
    );
  }

  if (sized && option === undefined) {
    // Card / list: sizes are chosen on the product page.
    return (
      <Link href={`/shop/${product.id}/`} className={primary}>
        Choose size
      </Link>
    );
  }

  if (sized && !option) {
    return (
      <button type="button" disabled className={`w-full cursor-not-allowed rounded-full bg-ink/10 text-ink/55 ${pad}`}>
        Select a size
      </button>
    );
  }

  if (qty === 0) {
    return (
      <button type="button" onClick={() => setQty(key, 1)} className={primary}>
        <CartIcon className={size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5"} />
        Add to cart
      </button>
    );
  }

  return <Stepper id={key} qty={qty} name={product.name} small={size === "sm"} full />;
}

/** S / M / L… buttons for products that come in sizes. */
export function SizePicker({ product, value, onChange }: { product: Product; value: string; onChange: (size: string) => void }) {
  if (!product.sizes?.length) return null;
  return (
    <div>
      <p className="text-sm font-semibold">
        Size{value ? <span className="font-normal text-ink/60">: {value}</span> : <span className="font-normal text-ink/50"> — choose one</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
        {product.sizes.map((s) => {
          const on = value === s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(s)}
              className={`min-w-12 cursor-pointer rounded-xl border-2 px-3 py-2 text-sm font-semibold transition-colors ${
                on ? "border-brand bg-brand text-paper" : "border-ink/15 text-ink hover:border-brand hover:text-brand"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>
    </div>
  );
}
