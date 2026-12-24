import type { BookingCategory } from "@/lib/booking-types";
import { BRAID_BOOK_COVER, BRAID_BOOK_END_PAGE, BRAID_BOOK_STYLES } from "@/lib/braid-book-data";
import { itemPrices } from "@/lib/pricing-ranges";
import { formatPrice } from "@/lib/utils/price";

export type BraidBookStyle = {
    id: number;
    name: string;
    image: string;
    title?: string;
    subtitle?: string;
    wearTime?: string;
    styleLink?: string;
    /** Optional price typed in admin. Empty means "use the lowest booking price". */
    price?: string;
    preserveTips?: string[];
    bestFor?: string[];
};

export type BraidBookContent = {
    cover: typeof BRAID_BOOK_COVER;
    styles: BraidBookStyle[];
    endPage: Omit<typeof BRAID_BOOK_END_PAGE, "rituals"> & { rituals: string[][] };
};

/** The lowest price of one booking page, small enough to send to the browser. */
export type BookingPrice = { name: string; path: string; price: number };

export type BraidBookPage = {
    id: number;
    name: string;
    shortName: string;
    description: string;
    lasts: string;
    price: string | null;
    href: string | null;
    image: string;
    tips: string[];
};

export const DEFAULT_BRAID_BOOK = {
    cover: BRAID_BOOK_COVER,
    styles: BRAID_BOOK_STYLES,
    endPage: BRAID_BOOK_END_PAGE,
} as BraidBookContent;

const tidy = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim();
const sameName = (a: string, b: string) => tidy(a).toLowerCase() === tidy(b).toLowerCase();
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** Reads what admin saved. Anything missing or broken falls back to the built-in book. */
export function parseBraidBook(saved: string | null | undefined): BraidBookContent {
    if (!saved) return DEFAULT_BRAID_BOOK;
    try {
        const parsed = JSON.parse(saved);
        const styles = (Array.isArray(parsed) ? parsed : parsed?.styles) as BraidBookStyle[] | undefined;
        const valid = Array.isArray(styles)
            ? styles.filter(style => style && Number.isFinite(Number(style.id)) && style.name && style.image)
            : [];
        if (valid.length === 0) return DEFAULT_BRAID_BOOK;
        const endPage = { ...BRAID_BOOK_END_PAGE, ...parsed?.endPage };
        if (!Array.isArray(endPage.rituals)) endPage.rituals = BRAID_BOOK_END_PAGE.rituals;
        return { cover: { ...BRAID_BOOK_COVER, ...parsed?.cover }, styles: valid, endPage };
    } catch {
        return DEFAULT_BRAID_BOOK;
    }
}

export function bookingPrices(categories: BookingCategory[]): BookingPrice[] {
    const lowest = (items: Parameters<typeof itemPrices>[0][]) => {
        const prices = items.flatMap(itemPrices).filter(price => price > 0);
        return prices.length ? Math.min(...prices) : null;
    };
    return categories.flatMap(category => {
        const subcategories = category.subcategories ?? [];
        const entries = [
            { name: category.name, path: category.slug, price: lowest([...(category.items ?? []), ...subcategories.flatMap(sub => sub.items ?? [])]) },
            ...subcategories.map(sub => ({ name: sub.name, path: `${category.slug}/${sub.slug}`, price: lowest(sub.items ?? []) })),
        ];
        return entries.filter((entry): entry is BookingPrice => entry.price !== null);
    });
}

/** "/booking/locs/soft" → "locs/soft" */
export const bookingPath = (style: BraidBookStyle) =>
    tidy(style.styleLink).replace(/^https?:\/\/[^/]+/, "").replace(/^\/(booking\/)?/, "").replace(/[/?#]*$/, "");

/** The booking price for a style: by its exact name first, then by the page its button opens. */
export function automaticPrice(style: BraidBookStyle, prices: BookingPrice[]): number | null {
    const path = bookingPath(style);
    const match = prices.find(entry => entry.path.includes("/") && sameName(entry.name, style.name))
        ?? prices.find(entry => entry.path === path);
    return match?.price ?? null;
}

export function braidBookPrice(style: BraidBookStyle, prices: BookingPrice[]): string | null {
    const typed = Number(String(style.price ?? "").replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0]);
    if (typed > 0) return formatPrice(typed);
    const automatic = automaticPrice(style, prices);
    return automatic === null ? null : formatPrice(automatic);
}

/** Only pages of this site or https addresses, so a saved link can't run code. */
function safeLink(link: string | undefined): string | null {
    const clean = tidy(link);
    return /^(\/(?![/\\])|https:\/\/)/i.test(clean) ? clean : null;
}

/** "4 – 8 Weeks" → "4 to 8 weeks" */
export function wearTimeLabel(wearTime: string | undefined): string {
    const text = tidy(wearTime);
    const range = text.match(/^(\d+)\s*(?:-|–|—|to)\s*(\d+)\s*weeks?$/i);
    return range ? `${range[1]} to ${range[2]} weeks` : text;
}

export function braidBookPages(styles: BraidBookStyle[], prices: BookingPrice[]): BraidBookPage[] {
    const short = (name: string) => tidy(name).replace(/\s+(braids|twists)$/i, "");
    return styles.map(style => {
        const name = tidy(style.name);
        const isShared = styles.filter(other => sameName(short(other.name), short(name))).length > 1;
        const words = (style.bestFor ?? []).map(tidy).filter(Boolean).join(", ").toLowerCase();
        return {
            id: Number(style.id),
            name,
            shortName: isShared ? name : short(name),
            description: words ? sentence(words[0].toUpperCase() + words.slice(1)) : "",
            lasts: wearTimeLabel(style.wearTime),
            price: braidBookPrice(style, prices),
            href: safeLink(style.styleLink),
            image: style.image,
            tips: (style.preserveTips ?? []).map(tidy).filter(Boolean).map(sentence),
        };
    });
}

/** Drops the empty lines left behind while typing in admin. Everything else is kept as saved. */
export function cleanBraidBook(content: BraidBookContent): BraidBookContent {
    const lines = (list?: string[]) => (list ?? []).map(tidy).filter(Boolean);
    return {
        ...content,
        styles: content.styles.map(style => ({ ...style, bestFor: lines(style.bestFor), preserveTips: lines(style.preserveTips) })),
    };
}
