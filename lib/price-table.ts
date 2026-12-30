import type { BookingItem, LengthOption } from "@/lib/booking-types";
import { itemPriceRangeLabel, itemPrices } from "@/lib/pricing-ranges";
import { isSize, lengthLabel, lengthRank, styleTitle } from "@/lib/style-rows";

/** What a booking link has already chosen. The style's page reads it from the address. */
export type BookingChoice = { service?: string; option?: string; length?: string };

export type PriceCell = { price: string; choice: BookingChoice };

export type PriceTable = {
    /** What the row names are, such as "Length". */
    heading: string;
    columns: string[];
    rows: Array<{ label: string; choice: BookingChoice; prices: Array<PriceCell | null> }>;
};

const SIZE_ORDER = ["jumbo", "large", "medium", "smedium", "small", "xsmall"];

export const itemName = (item: BookingItem) => styleTitle(item.name).replace(/(\w)\(/g, "$1 (");
const sizeRank = (item: BookingItem) => SIZE_ORDER.indexOf(item.name.replace(/\([^)]*\)/g, "").toLowerCase().replace(/[^a-z]/g, ""));

const optionPrice = (item: BookingItem, option: LengthOption) => itemPriceRangeLabel({ ...item, pricingMode: "BY_LENGTH", lengthOptions: [option] });

/** Biggest braids first, and "2 Cornrows" before "4 Cornrows". Anything else keeps its saved order. */
export function sortItems(items: BookingItem[]): BookingItem[] {
    if (items.every(item => isSize(item.name))) return [...items].sort((a, b) => sizeRank(a) - sizeRank(b));
    if (items.every(item => /^\s*\d/.test(item.name))) return [...items].sort((a, b) => parseInt(a.name) - parseInt(b.name));
    return items;
}

/** Every price of a style, laid out by size and length. Null when there is only one thing to book. */
export function priceTable(allItems: BookingItem[]): PriceTable | null {
    const items = sortItems(allItems.filter(item => itemPrices(item).length > 0));
    const options = items.map(item => item.pricingMode === "FIXED" ? [] : (item.lengthOptions ?? []).filter(option => optionPrice(item, option)));

    if (items.length === 0) return null;
    if (items.length === 1 && options[0].length < 2) return null;

    const all = options.flat();
    const names = [...new Set(all.map(option => lengthLabel(option.name)))];
    const areLengths = names.every(name => lengthRank(name) >= 0);
    if (areLengths) names.sort((a, b) => lengthRank(a) - lengthRank(b));

    const cell = (index: number, name: string): PriceCell | null => {
        const option = options[index].find(candidate => lengthLabel(candidate.name) === name);
        const price = option && optionPrice(items[index], option);
        return price ? { price, choice: { service: items[index].id?.toString(), option: option.id?.toString() } } : null;
    };
    const itemHeading = items.every(item => isSize(item.name)) ? "Size" : "Style";

    if (items.length === 1) {
        return { heading: areLengths ? "Length" : "Option", columns: ["Price"], rows: names.map(name => ({ label: name, choice: cell(0, name)!.choice, prices: [cell(0, name)] })) };
    }

    // Without choices in common there is nothing to line up, so each item gets one line.
    if (options.some(list => list.length === 0) || names.length === all.length) {
        return {
            heading: itemHeading,
            columns: ["Price"],
            rows: items.map((item, index) => {
                const only = options[index].length === 1 ? options[index][0].id?.toString() : undefined;
                const choice = { service: item.id?.toString(), option: only };
                return { label: itemName(item), choice, prices: [{ price: itemPriceRangeLabel(item)!, choice }] };
            }),
        };
    }

    // Plain sizes are short enough to be column titles. Longer names go down the side.
    if (items.every(item => isSize(item.name) && !item.name.includes("("))) {
        return {
            heading: areLengths ? "Length" : "Option",
            columns: items.map(itemName),
            rows: names.map(name => ({ label: name, choice: { length: name }, prices: items.map((_, index) => cell(index, name)) })),
        };
    }
    return {
        heading: itemHeading,
        columns: names,
        rows: items.map((item, index) => ({ label: itemName(item), choice: { service: item.id?.toString() }, prices: names.map(name => cell(index, name)) })),
    };
}
