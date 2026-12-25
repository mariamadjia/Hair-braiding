import type { BookingItem, BookingSubcategory } from "@/lib/booking-types";

const DEFAULT_DESCRIPTIONS: Record<string, string> = {
    "box-braids/knotless": "Flat, light roots with no knot.",
    "box-braids/bohemian": "Braids with loose curls.",
    "box-braids/bora-bora": "Soft waves with slim braids.",
    "box-braids/bohemian-french-curl": "Bouncy curls with slim braids.",
    "box-braids/french-curls": "Straight braids with curly ends.",
    "box-braids/goddess-braids": "Neat braids with curly ends.",
    "box-braids/classic-box-braids": "A small knot at the root.",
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

/** Tells clients what to pick on a style's page. Null when there is only one thing to book. */
export function choiceIntro(items: BookingItem[]): string | null {
    if (items.length < 2) return hasLengths(items) ? "Choose your length when you book." : null;
    return items.every(item => isSize(item.name)) ? "Choose your size." : "Choose your style.";
}

/** What a style's page offers ("6 sizes") and the button that opens it. With one thing to book, there is nothing to count. */
export function styleChoices(items: BookingItem[]): { count: string | null; button: string } {
    if (items.length < 2) return { count: null, button: "Select" };
    const choices = items.every(item => isSize(item.name)) ? "sizes" : "options";
    return { count: `${items.length} ${choices}`, button: `See ${choices}` };
}

/** True when clients pick a braid length, not just a size or another option. */
export function hasLengths(items: BookingItem[]): boolean {
    return items.some(item => (item.lengthOptions ?? []).some(option => lengthRank(option.name) >= 0));
}
