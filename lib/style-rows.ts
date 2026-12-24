import type { BookingItem, BookingSubcategory } from "@/lib/booking-types";

const DEFAULT_DESCRIPTIONS: Record<string, string> = {
    "box-braids/knotless": "Flat, light roots with no knot.",
    "box-braids/bohemian": "Braids with loose curls left out along the length.",
    "box-braids/bora-bora": "Full, soft waves with slim braids mixed in.",
    "box-braids/bohemian-french-curl": "Loose, bouncy curls with slim braids mixed in.",
    "box-braids/french-curls": "Straight braids that end in soft, bouncy curls.",
    "box-braids/goddess-braids": "Neat braids with curly ends.",
    "box-braids/classic-box-braids": "Classic box braids with a small knot at the root.",
};

/** The saved summary for a style, or the default one. Null when there is neither. */
export function styleDescription(categorySlug: string, style: BookingSubcategory): string | null {
    return style.summary?.trim() || DEFAULT_DESCRIPTIONS[`${categorySlug}/${style.slug}`] || null;
}

/** Tidies the spacing and the "Conrows" spelling of a stored style name. */
export function styleTitle(name: string): string {
    return name
        .replace(/\b(c)onrows\b/gi, "$1ornrows")
        .replace(/\(\s+/g, "(")
        .replace(/\s+\)/g, ")")
        .replace(/\s+/g, " ")
        .trim();
}

const SIZES = new Set(["jumbo", "large", "medium", "smedium", "small", "xsmall"]);

// Shortest to longest.
const LENGTHS = ["shoulder", "armpit", "bra strap", "mid-back", "waist", "hip", "tailbone"];

const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");

function lengthRank(name: string | undefined): number {
    return LENGTHS.findIndex(length => letters(length) === letters(name ?? ""));
}

const isSize = (name: string) => SIZES.has(letters(name.replace(/\([^)]*\)/g, "")));

/** A stored length in one spelling ("Arm Pit" becomes "Armpit"). Other options keep their own name. */
export function lengthLabel(name: string | undefined): string {
    const length = LENGTHS[lengthRank(name)] ?? styleTitle(name ?? "");
    return length.charAt(0).toUpperCase() + length.slice(1);
}

/** "7 lengths", or "3 options" when the choices aren't lengths. Null when there is nothing to choose. */
export function choiceCount(item: BookingItem): string | null {
    const count = item.lengthOptions?.length ?? 0;
    if (hasLengths([item])) return count === 1 ? "1 length" : `${count} lengths`;
    return count > 1 ? `${count} options` : null;
}

/** "Medium Knotless" for a size, or the item's own name when it isn't one. */
export function sizeTitle(item: BookingItem, styleName: string): string {
    const name = styleTitle(item.name).replace(/(\w)\(/g, "$1 (");
    return isSize(name) && !name.includes("(") ? `${name} ${styleTitle(styleName)}` : name;
}

/** Tells clients what they pick on a style's page. Null when there is only one thing to book. */
export function choiceIntro(items: BookingItem[]): string | null {
    const lengths = hasLengths(items);
    if (items.length < 2) return lengths ? "Choose your length when you book." : null;
    const first = items.every(item => isSize(item.name)) ? "size" : "style";
    return lengths ? `Choose your ${first}, then your length.` : `Choose your ${first}.`;
}

/** True when clients pick a braid length, not just a size or another option. */
export function hasLengths(items: BookingItem[]): boolean {
    return items.some(item => (item.lengthOptions ?? []).some(option => lengthRank(option.name) >= 0));
}

/** "6 sizes, shoulder to tailbone". Leaves out whatever the services don't actually list. */
export function sizeAndLengthSummary(items: BookingItem[]): string | null {
    // Some styles list braid counts ("4 Feed-In Conrows") instead of sizes.
    const allSizes = items.every(item => isSize(item.name));
    const sizes = allSizes && items.length > 1 ? `${items.length} sizes` : null;

    const ranks = items.flatMap(item => (item.lengthOptions ?? []).map(option => lengthRank(option.name))).filter(rank => rank >= 0);
    const shortest = LENGTHS[Math.min(...ranks)];
    const longest = LENGTHS[Math.max(...ranks)];
    const lengths = ranks.length === 0 ? null : shortest === longest ? `${shortest} length` : `${shortest} to ${longest}`;

    const summary = [sizes, lengths].filter(Boolean).join(", ");
    return summary ? summary[0].toUpperCase() + summary.slice(1) : null;
}
