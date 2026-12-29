import type { BookingCategory, BookingItem, BookingSubcategory, LengthOption } from "@/lib/booking-types";
import type { GalleryImage } from "@/lib/types/gallery";
import { itemPrices, priceRangeLabel } from "@/lib/pricing-ranges";

export type StyleDetail = BookingSubcategory & { id: number };
export type LengthDraft = LengthOption & { key: string; name: string; price: string };
export type SizeDraft = Omit<BookingItem, "lengthOptions"> & { key: string; pricingMode: "FIXED" | "BY_LENGTH"; lengths: LengthDraft[] };
/** What is on screen for one style. The deposit is one amount for every size. */
export type StyleDraft = { sizes: SizeDraft[]; deposit: string; depositTouched: boolean };
export type Problem = { field: string; message: string };

export const MAX_PRICE = 10_000;
export const MAX_DEPOSIT = 1_000;

let keys = 0;
export const newKey = () => `new-${++keys}`;
export const sameName = (left?: string, right?: string) => (left ?? "").trim().toLowerCase() === (right ?? "").trim().toLowerCase();

/** Cents for a typed amount such as "120", "$120.50" or "1,200". NaN when it is not an amount. */
export function toCents(value?: string) {
    const clean = (value ?? "").trim().replace(/^\$/, "").replaceAll(",", "");
    return /^\d+(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : Number.NaN;
}

/** "$240.00" is typed and read as "240". */
const plainAmount = (value?: string) => {
    const cents = toCents(value);
    return Number.isNaN(cents) ? (value ?? "").replace(/^\$/, "").trim() : centsText(cents);
};
export const centsText = (cents: number) => cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);

const byOrder = <T extends { displayOrder?: number }>(items: readonly T[]) => items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (a.item.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.item.displayOrder ?? Number.MAX_SAFE_INTEGER) || a.index - b.index)
    .map(({ item }) => item);

export function toSizeDraft(item: BookingItem, key = `size-${item.id}`): SizeDraft {
    const { lengthOptions = [], ...rest } = item;
    return {
        ...rest,
        key,
        price: plainAmount(item.price),
        pricingMode: item.pricingMode ?? (lengthOptions.length ? "BY_LENGTH" : "FIXED"),
        sizePhotos: item.sizePhotos ?? [],
        lengths: lengthOptions.map(option => ({ ...option, key: `length-${option.id}`, name: option.name ?? "", price: plainAmount(option.price) })),
    };
}

/** The deposit every size shares. "mixed" when older sizes still differ. */
export function sharedDeposit(items: readonly Pick<BookingItem, "depositOverrideCents">[]): number | null | "mixed" {
    const amounts = new Set(items.map(item => item.depositOverrideCents ?? null));
    return amounts.size > 1 ? "mixed" : amounts.values().next().value ?? null;
}

export function toDraft(items: readonly BookingItem[]): StyleDraft {
    const deposit = sharedDeposit(items);
    return { sizes: byOrder(items).map(item => toSizeDraft(item)), deposit: typeof deposit === "number" ? centsText(deposit) : "", depositTouched: false };
}

/** One column for each length any size offers, keeping every size's own order where possible. */
export function lengthColumns(sizes: readonly SizeDraft[]): string[] {
    const columns: string[] = [];
    const find = (name: string) => columns.findIndex(column => sameName(column, name));
    for (const size of sizes) {
        if (size.pricingMode !== "BY_LENGTH") continue;
        size.lengths.forEach((length, index) => {
            if (find(length.name) >= 0) return;
            const before = size.lengths.slice(0, index).map(other => find(other.name)).filter(at => at >= 0).pop();
            const after = size.lengths.slice(index + 1).map(other => find(other.name)).find(at => at >= 0);
            columns.splice(before !== undefined ? before + 1 : after ?? columns.length, 0, length.name);
        });
    }
    return columns;
}

/** Customers read this next to a length, so a new one says the same as its neighbours. */
export function newLength(name: string, draft: StyleDraft, defaultDepositCents: number): LengthDraft {
    const known = draft.sizes.flatMap(size => size.lengths).find(length => length.notes?.trim());
    const cents = toCents(draft.deposit);
    return { key: newKey(), name, price: "", notes: known?.notes ?? `$${((Number.isNaN(cents) ? defaultDepositCents : cents) / 100).toFixed(2)} deposit required` };
}

/** Puts a length where its column is, so the size keeps the order of the table. */
export function insertLength(size: SizeDraft, length: LengthDraft, columns: readonly string[]): SizeDraft {
    const rank = (name: string) => columns.findIndex(column => sameName(column, name));
    const at = size.lengths.findIndex(other => rank(other.name) > rank(length.name));
    const lengths = [...size.lengths];
    lengths.splice(at < 0 ? lengths.length : at, 0, length);
    return { ...size, lengths };
}

/* ---------- What has changed ---------- */

/** Anything other than an amount: these sizes are saved whole. */
function shapeChanged(size: SizeDraft, original?: SizeDraft) {
    if (!original) return true;
    return size.name.trim() !== original.name.trim()
        || size.pricingMode !== original.pricingMode
        || JSON.stringify(size.sizePhotos) !== JSON.stringify(original.sizePhotos)
        || JSON.stringify(size.lengths.map(length => [length.id, length.name.trim()])) !== JSON.stringify(original.lengths.map(length => [length.id, length.name.trim()]));
}
const pricesChanged = (size: SizeDraft, original: SizeDraft) => size.pricingMode === "FIXED"
    ? !sameAmount(size.price, original.price)
    : size.lengths.some((length, index) => !sameAmount(length.price, original.lengths[index]?.price));
const sameAmount = (left?: string, right?: string) => left === right || toCents(left) === toCents(right);

export type SavePlan = { prices: SizeDraft[]; whole: SizeDraft[]; deposit: boolean; order: boolean };

export function planSave(original: StyleDraft, draft: StyleDraft): SavePlan {
    const plan: SavePlan = { prices: [], whole: [], deposit: draft.depositTouched, order: false };
    for (const size of draft.sizes) {
        const before = original.sizes.find(other => other.id !== undefined && other.id === size.id);
        if (!before || shapeChanged(size, before)) plan.whole.push(size);
        // An old regular/knotless choice is cleared when its size is saved, which only a whole save can do.
        else if (pricesChanged(size, before)) (size.foundationChoicesEnabled || size.knotlessPricingMode === "SEPARATE" ? plan.whole : plan.prices).push(size);
    }
    const saved = draft.sizes.filter(size => size.id !== undefined).map(size => size.id);
    const known = original.sizes.map(size => size.id).filter(id => saved.includes(id));
    plan.order = saved.some((id, index) => id !== known[index]);
    return plan;
}

/** Brings in what the server has now, without losing what was typed but not saved yet. */
export function rebase(original: StyleDraft, draft: StyleDraft, items: readonly BookingItem[]): StyleDraft {
    const plan = planSave(original, draft);
    const typed = new Set([...plan.prices, ...plan.whole]);
    return {
        ...draft,
        deposit: draft.depositTouched ? draft.deposit : toDraft(items).deposit,
        sizes: draft.sizes.map(size => {
            const fresh = size.id ? items.find(item => item.id === size.id) : undefined;
            if (!fresh) return size;
            return typed.has(size) ? { ...size, version: fresh.version, displayOrder: fresh.displayOrder } : toSizeDraft(fresh, size.key);
        }),
    };
}

export const hasChanges = (plan: SavePlan) => plan.deposit || plan.order || plan.prices.length > 0 || plan.whole.length > 0;

export const priceField = (size: SizeDraft, length?: LengthDraft) => `price-${size.key}${length ? `-${length.key}` : ""}`;

/** The first thing that stops a save. Only sizes that will be saved are checked. */
export function findProblem(draft: StyleDraft, plan: SavePlan): Problem | null {
    const changed = new Set([...plan.prices, ...plan.whole]);
    const valid = (value: string) => { const cents = toCents(value); return cents > 0 && cents <= MAX_PRICE * 100; };
    for (const size of draft.sizes) {
        if (!changed.has(size)) continue;
        if (size.pricingMode === "FIXED") {
            if (!valid(size.price)) return { field: priceField(size), message: `${size.name}: enter a price above $0, up to $10,000.` };
            continue;
        }
        if (!size.lengths.length) return { field: `edit-${size.key}`, message: `${size.name} needs at least one length.` };
        const length = size.lengths.find(option => !valid(option.price));
        if (length) return { field: priceField(size, length), message: `${size.name}, ${length.name}: enter a price above $0, up to $10,000.` };
    }
    const deposit = draft.deposit.trim();
    if (draft.depositTouched && deposit && !(toCents(deposit) <= MAX_DEPOSIT * 100)) {
        return { field: "style-deposit", message: "Use a deposit from $0 to $1,000, or leave it empty." };
    }
    return null;
}

/** A size as the server expects it. Customers no longer choose regular or knotless, so that is always off. */
export function toItem(size: SizeDraft): BookingItem {
    const { key: _key, lengths, ...item } = size;
    return {
        ...item,
        name: size.name.trim(),
        price: size.pricingMode === "FIXED" ? centsText(toCents(size.price)) : size.price,
        foundationChoicesEnabled: false,
        knotlessPricingMode: "ADJUSTMENT",
        knotlessPriceAdjustment: "0",
        lengthOptions: size.pricingMode === "FIXED" ? [] : lengths.map(({ key: _lengthKey, ...length }, displayOrder) => ({ ...length, displayOrder, name: length.name.trim(), price: centsText(toCents(length.price)), knotlessPrice: "" })),
    };
}

/* ---------- The list ---------- */

export type Photos = Map<number, GalleryImage[]>;

export function groupPhotos(images: readonly (GalleryImage & { displayOrder?: number })[]): Photos {
    const photos: Photos = new Map();
    for (const image of byOrder(images)) if (image.subcategoryId) photos.set(image.subcategoryId, [...photos.get(image.subcategoryId) ?? [], image]);
    return photos;
}

export const coverPhoto = (style: BookingSubcategory, photos: Photos | null) => photos?.get(style.id!)?.[0]?.imageUrl || style.image || "";

/** Missing size photos never count: they are optional. */
export function styleIssues(style: BookingSubcategory, photos: Photos | null): string[] {
    return [!style.items?.length && "No sizes yet", photos && !coverPhoto(style, photos) && "No photo yet"].filter((issue): issue is string => Boolean(issue));
}

export const stylePrices = (style: BookingSubcategory) => priceRangeLabel((style.items ?? []).flatMap(itemPrices).filter(price => price > 0));

export type ListOrder = "website" | "name" | "newest" | "oldest";

export function sortCategories(categories: readonly BookingCategory[], order: ListOrder, updatedAt: (slug: string) => string | undefined) {
    const time = (category: BookingCategory) => new Date(updatedAt(category.slug) ?? 0).getTime() || 0;
    if (order === "name") return [...categories].sort((a, b) => a.name.localeCompare(b.name));
    if (order === "newest") return [...categories].sort((a, b) => time(b) - time(a));
    if (order === "oldest") return [...categories].sort((a, b) => time(a) - time(b));
    return byOrder(categories);
}

export const sortedStyles = (category: BookingCategory) => byOrder(category.subcategories ?? []);

export function updatedLabel(value?: string) {
    const timestamp = new Date(value ?? "").getTime();
    if (!Number.isFinite(timestamp)) return "Updated recently";
    const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86_400_000));
    if (days === 0) return "Updated today";
    const [amount, unit] = days < 7 ? [days, "day"] : days < 35 ? [Math.floor(days / 7), "week"] : days < 365 ? [Math.floor(days / 30), "month"] : [Math.floor(days / 365), "year"];
    return `Updated ${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
}
