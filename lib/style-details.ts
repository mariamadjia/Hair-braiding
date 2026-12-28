import type { BookingCategory, BookingItem, BookingSubcategory } from "@/lib/booking-types";
import { itemPrices } from "@/lib/pricing-ranges";
import { hasLengths, isSize, lengthLabel, lengthRank, sizeRank, styleDescription, styleTitle } from "@/lib/style-rows";
import { formatPrice } from "@/lib/utils/price";

export type StyleDetails = { description: string | null; facts: { label: string; value: string }[] };

const range = (labels: string[]) => {
    const last = labels[labels.length - 1];
    if (labels.length < 2) return last;
    return `${labels[0]} ${labels.length === 2 ? "and" : "to"} ${last}`;
};

function priceFact(items: BookingItem[]): string | null {
    const prices = items.flatMap(itemPrices).filter(price => price > 0);
    if (!prices.length) return null;
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    return lowest === highest ? formatPrice(lowest) : `${formatPrice(lowest)} to ${formatPrice(highest)}`;
}

function sizeFact(items: BookingItem[]): { label: string; value: string } | null {
    if (items.length && items.every(item => isSize(item.name))) {
        const sizes = [...items].sort((a, b) => sizeRank(a.name) - sizeRank(b.name))
            .map(item => styleTitle(item.name.replace(/\([^)]*\)/g, "")));
        return { label: sizes.length === 1 ? "Size" : "Sizes", value: range(sizes) };
    }
    return items.length > 1 ? { label: "Options", value: `${items.length} to choose from` } : null;
}

function lengthFact(items: BookingItem[]): { label: string; value: string } | null {
    if (!hasLengths(items)) return null;
    const ranks = new Map(items.flatMap(item => item.lengthOptions ?? [])
        .filter(option => lengthRank(option.name) >= 0)
        .map(option => [lengthRank(option.name), lengthLabel(option.name)]));
    const lengths = [...ranks].sort(([a], [b]) => a - b)
        .map(([, name], index) => index ? name.toLowerCase() : name);
    return { label: lengths.length === 1 ? "Length" : "Lengths", value: range(lengths) };
}

/** The deposit, only when everything saved for the style names the same amount. */
function depositFact(items: BookingItem[]): string | null {
    const amounts = new Set(items.flatMap(item => {
        if (item.depositOverrideCents != null) return [item.depositOverrideCents / 100];
        return [item.notes, ...(item.lengthOptions ?? []).map(option => option.notes)]
            .map(note => /\$\s*([\d,.]+)\s*deposit/i.exec(note ?? "")?.[1])
            .filter(amount => amount !== undefined)
            .map(amount => Number(amount.replace(/,/g, "")));
    }));
    const [amount] = amounts;
    return amounts.size === 1 && amount > 0 ? formatPrice(amount) : null;
}

/** What the photo viewer says about a style. Anything that isn't saved is left out. */
export function styleDetails(categorySlug: string, style: BookingSubcategory): StyleDetails {
    const items = style.items ?? [];
    const price = priceFact(items);
    const deposit = depositFact(items);
    return {
        description: styleDescription(categorySlug, style),
        facts: [
            price && { label: "Price", value: price },
            sizeFact(items),
            lengthFact(items),
            deposit && { label: "Deposit", value: deposit },
        ].filter(fact => !!fact),
    };
}

/** Details for every style, by "category/style". */
export function allStyleDetails(categories: BookingCategory[]): Record<string, StyleDetails> {
    return Object.fromEntries(categories.flatMap(category =>
        (category.subcategories ?? []).map(style => [`${category.slug}/${style.slug}`, styleDetails(category.slug, style)])));
}
