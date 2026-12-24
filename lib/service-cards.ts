import type { BookingCategory } from "@/lib/booking-types";
import { itemPrices } from "@/lib/pricing-ranges";
import { formatPrice } from "@/lib/utils/price";

type Copy = { description: string; short?: string };

const DEFAULT_COPY: Record<string, Copy> = {
    "box-braids": { description: "Neat, classic braids, with or without knots at the root." },
    "miracle-knots": {
        description: "Knotless braids for a natural look, less tension, and lasting comfort.",
        short: "Knotless braids with less tension and lasting comfort.",
    },
    twists: {
        description: "Light two-strand styles, from soft springs to long Senegalese.",
        short: "Light two-strand styles, from springs to Senegalese.",
    },
    conrows: {
        description: "Clean parts and creative patterns, worn down, up or half and half.",
        short: "Clean parts and creative patterns, worn up or down.",
    },
    locs: { description: "The look of long locs, with no commitment." },
    crochets: { description: "Big volume with flexible styling, on a protective base." },
    men: { description: "Sharp cornrows and twists on natural hair." },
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
export function serviceCopy(slug: string, saved?: string | null): Required<Copy> {
    const written = saved?.trim();
    if (written && !OLD_DEFAULTS.has(written)) return { description: written, short: written };
    const copy = DEFAULT_COPY[slug] ?? { description: written || GENERIC_DESCRIPTION };
    return { description: copy.description, short: copy.short ?? copy.description };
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

function styleName(name: string, category: string): string {
    const clean = name
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/\b(c)onrows\b/gi, "$1ornrows")
        .replace(/\s+/g, " ")
        .trim();
    const suffix = ` ${category}`.toLowerCase();
    return clean.toLowerCase().endsWith(suffix) ? clean.slice(0, -suffix.length) : clean;
}

/** "Knotless, Bohemian, Bora Bora, French Curls + 3 more", with "+ 3 more" kept on one line. */
export function styleSummary(category: BookingCategory, shown = 4): string | null {
    const title = serviceName(category.name);
    const names = [...(category.subcategories ?? []), ...(category.items ?? [])]
        .map(style => styleName(style.name, title))
        .filter(Boolean);
    if (names.length === 0) return null;
    if (names.length === 1) {
        const kind = title.split(" ").at(-1) ?? "";
        return names[0].toLowerCase().includes(kind.toLowerCase()) ? names[0] : `${names[0]} ${kind}`;
    }
    const more = names.length - shown;
    return names.slice(0, shown).join(", ") + (more > 0 ? ` +\u00a0${more}\u00a0more` : "");
}

/** The lowest price in a service. `isFrom` is false when there is only one price. */
export function startingPrice(category: BookingCategory): { label: string; isFrom: boolean } | null {
    const items = [
        ...(category.items ?? []),
        ...(category.subcategories ?? []).flatMap(style => style.items ?? []),
    ];
    const prices = items.flatMap(itemPrices).filter(price => price > 0);
    if (prices.length === 0) return null;
    return { label: formatPrice(Math.min(...prices)), isFrom: new Set(prices).size > 1 };
}
