import type { BookingItem, BookingSubcategory } from "@/lib/booking-types";
import { formatPrice } from "@/lib/utils/price";

function configuredPrice(value: string | undefined): number | null {
    if (!value?.trim()) return null;
    const parsed = Number(value.replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
}

export function itemPrices(item: BookingItem): number[] {
    const prices: number[] = [];
    const basePrice = configuredPrice(item.price);
    if ((item.pricingMode === "FIXED" || !item.lengthOptions?.length) && basePrice !== null) prices.push(basePrice);

    for (const option of item.lengthOptions ?? []) {
        const price = configuredPrice(option.price);
        if (price !== null) prices.push(price);
    }
    return prices;
}

export function priceRangeLabel(prices: number[]): string | null {
    if (prices.length === 0) return null;
    const minimum = Math.min(...prices);
    const maximum = Math.max(...prices);
    return minimum === maximum ? formatPrice(minimum) : `${formatPrice(minimum)} – ${formatPrice(maximum)}`;
}

export function itemPriceRangeLabel(item: BookingItem): string | null {
    return priceRangeLabel(itemPrices(item));
}

export function subcategoryPriceRangeLabel(subcategory: BookingSubcategory): string | null {
    return priceRangeLabel((subcategory.items ?? []).flatMap(itemPrices));
}

const LENGTH_NAME = /shoulder|arm\s*-?pit|bra\b|back|waist|hip|tailbone|butt|length/i;

/** Says what a price range depends on, or null when there is only one price. */
export function priceVariationLabel(items: BookingItem[]): string | null {
    if (new Set(items.flatMap(itemPrices)).size < 2) return null;
    const bySize = items.filter(item => itemPrices(item).length > 0).length > 1;
    const byLength = items.some(item => {
        const lengths = (item.lengthOptions ?? []).filter(option => LENGTH_NAME.test(option.name ?? ""));
        return lengths.length > 1;
    });
    if (bySize && byLength) return "Varies by size and length";
    if (bySize) return "Varies by size";
    if (byLength) return "Varies by length";
    return "Varies by option";
}
