import type { BookingCategory, BookingItem } from "@/lib/booking-types";
import { itemPrices } from "@/lib/pricing-ranges";
import { formatPrice } from "@/lib/utils/price";

// Short enough to stay on one line on a phone.
const DEFAULT_DESCRIPTIONS: Record<string, string> = {
    "box-braids": "Classic, with or without knots.",
    "miracle-knots": "A natural look with less tension.",
    twists: "Light two-strand styles.",
    conrows: "Clean parts, worn up or down.",
    locs: "The look of locs, no commitment.",
    crochets: "Big volume, flexible styling.",
    men: "Natural cornrows and twists.",
};

const GENERIC_DESCRIPTION = "Explore this collection and choose the style that feels like you.";

// Text the old page filled in by itself. Some of it was saved in admin unchanged,
// so it counts as "nothing written yet" and the defaults above are used instead.
const OLD_DEFAULTS = new Set([
    GENERIC_DESCRIPTION,
    "Classic box braids in a variety of lengths and sizes to match your look.",
    "Two-strand twists and passion twists for a natural and elegant style.",
    "Knotless braids for a natural look, less tension, and lasting comfort.",
    "Neat and trendy braids for men. Styles that make a statement.",
    "Beautiful loc styles designed around your texture and personal expression.",
    "Precision cornrows with clean parts, creative patterns, and a polished finish.",
    "Protective crochet styles with beautiful volume and flexible styling options.",
]);

/** The description for one service: what was written in admin, or the default. */
export function serviceDescription(slug: string, saved?: string | null): string {
    const written = saved?.trim();
    if (written && !OLD_DEFAULTS.has(written)) return written;
    return DEFAULT_DESCRIPTIONS[slug] ?? (written || GENERIC_DESCRIPTION);
}

const DISPLAY_NAMES: Record<string, string> = {
    conrows: "Cornrows",
    crochets: "Crochet",
    mens: "Men’s Braids",
};

/** Tidies the stored name for display. Renaming the service in admin takes over. */
export function serviceName(name: string): string {
    const base = name.trim().replace(/\s+styles?$/i, "");
    return DISPLAY_NAMES[base.toLowerCase()] ?? base;
}

/** "From $90", or just "$130" when there is only one price. Null when no price is set. */
export function startingPrice(items: BookingItem[]): string | null {
    const prices = items.flatMap(itemPrices).filter(price => price > 0);
    if (prices.length === 0) return null;
    const lowest = formatPrice(Math.min(...prices));
    return new Set(prices).size > 1 ? `From ${lowest}` : lowest;
}

/** Everything that can be booked in a service, across all its styles. */
export function serviceItems(category: BookingCategory): BookingItem[] {
    return [...(category.items ?? []), ...(category.subcategories ?? []).flatMap(style => style.items ?? [])];
}
