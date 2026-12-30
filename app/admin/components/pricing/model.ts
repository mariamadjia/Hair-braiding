import type { BookingItem, CategoriesData, LengthOption } from "@/lib/booking-types";
import { formatCents } from "@/lib/admin-format";
import { itemName, sortItems } from "@/lib/price-table";
import { hasLengths, isSize, lengthLabel, lengthRank, styleTitle } from "@/lib/style-rows";
import { centsText, MAX_DEPOSIT, MAX_PRICE, sharedDeposit, toCents } from "../services/model";

export type Style = { key: string; name: string; categorySlug: string; categoryName: string; items: BookingItem[] };
/** One price. Its key stays the same when the prices are loaded again, so typed prices are not lost. */
export type Cell = { key: string; item: BookingItem; option?: LengthOption; label: string };
export type Grid = { heading: string; columns: string[]; rows: { label: string; cells: (Cell | null)[] }[] };
/** Only what was changed. A deposit left empty uses the usual deposit. */
export type Drafts = { prices: Record<string, string>; deposits: Record<string, string>; usual?: string };
export const NO_DRAFTS: Drafts = { prices: {}, deposits: {} };

export function toStyles(data: CategoriesData): Style[] {
    return data.categories.flatMap(category => {
        const subcategories = category.subcategories ?? [];
        // The server can list the sizes of a style a second time under its category.
        const nested = new Set(subcategories.flatMap(style => (style.items ?? []).map(item => item.id)));
        const direct = (category.items ?? []).filter(item => !nested.has(item.id));
        return [{ slug: "", name: category.name, items: direct }, ...subcategories]
            .map(style => ({ key: `${category.slug}/${style.slug}`, name: styleTitle(style.name), categorySlug: category.slug, categoryName: category.name, items: (style.items ?? []).filter(item => item.id) }))
            .filter(style => style.items.length > 0);
    });
}

const isFixed = (item: BookingItem) => item.pricingMode === "FIXED" || !item.lengthOptions?.length;

function itemCells(item: BookingItem): Cell[] {
    if (isFixed(item)) return [{ key: `${item.id}`, item, label: "Price" }];
    return item.lengthOptions!.map(option => ({ key: `${item.id}:${option.id}`, item, option, label: lengthLabel(option.name) }));
}

/** Every price of a style, laid out like the price table customers see. Prices that are still missing are kept. */
export function toGrid(style: Style): Grid {
    const items = sortItems([...style.items].sort((a, b) => (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER)));
    const cells = items.map(itemCells);
    const heading = items.every(item => isSize(item.name)) ? "Size" : "Style";
    if (items.length === 1) {
        return { heading: isFixed(items[0]) ? "" : hasLengths(items) ? "Length" : "Option", columns: ["Price"], rows: cells[0].map(cell => ({ label: isFixed(items[0]) ? itemName(items[0]) : cell.label, cells: [cell] })) };
    }
    if (cells.every(list => list.length === 1)) {
        return { heading, columns: ["Price"], rows: items.map((item, index) => ({ label: itemName(item), cells: cells[index] })) };
    }

    const names = [...new Set(cells.flat().map(cell => cell.label))];
    const areLengths = names.every(name => lengthRank(name) >= 0);
    if (areLengths) names.sort((a, b) => lengthRank(a) - lengthRank(b));
    // Nothing lines up, or a size has the same length twice, so each price gets its own line.
    if (names.length === cells.flat().length || cells.some(list => new Set(list.map(cell => cell.label)).size < list.length)) {
        return { heading, columns: ["Price"], rows: items.flatMap((item, index) => cells[index].map(cell => ({ label: cell.option ? `${itemName(item)}, ${cell.label}` : itemName(item), cells: [cell] }))) };
    }
    const at = (index: number, name: string) => cells[index].find(cell => cell.label === name) ?? null;
    if (items.every(item => isSize(item.name) && !item.name.includes("(") && !isFixed(item))) {
        return { heading: hasLengths(items) ? "Length" : "Option", columns: items.map(itemName), rows: names.map(name => ({ label: name, cells: items.map((_, index) => at(index, name)) })) };
    }
    return { heading, columns: names, rows: items.map((item, index) => ({ label: itemName(item), cells: names.map(name => at(index, name)) })) };
}

export const styleCells = (style: Style) => style.items.flatMap(itemCells);

/** "$240.00" is shown and typed as "240". */
export const savedPrice = ({ item, option }: Cell) => {
    const raw = (option ? option.price : item.price) ?? "";
    const cents = toCents(raw);
    return Number.isNaN(cents) ? raw.replace(/^\$/, "").trim() : centsText(cents);
};
export const priceOf = (cell: Cell, drafts: Drafts) => drafts.prices[cell.key] ?? savedPrice(cell);
export const validPrice = (value: string) => { const cents = toCents(value); return cents > 0 && cents <= MAX_PRICE * 100; };
export const validDeposit = (value: string) => { const cents = toCents(value); return cents >= 0 && cents <= MAX_DEPOSIT * 100; };
const sameAmount = (left: string, right: string) => left.trim() === right.trim() || toCents(left) === toCents(right);

const edit = (all: Record<string, string>, key: string, saved: string, value: string) => {
    const { [key]: _, ...rest } = all;
    return sameAmount(saved, value) ? rest : { ...rest, [key]: value };
};
export const setPrice = (drafts: Drafts, cell: Cell, value: string): Drafts => ({ ...drafts, prices: edit(drafts.prices, cell.key, savedPrice(cell), value) });

/** The deposit of a style. Older sizes can still have different ones, and then it is "mixed". */
export const savedDeposit = (style: Style) => {
    const deposit = sharedDeposit(style.items);
    return deposit === "mixed" ? deposit : deposit === null ? "" : centsText(deposit);
};
export function setDeposit(drafts: Drafts, style: Style, value: string): Drafts {
    const saved = savedDeposit(style);
    return { ...drafts, deposits: saved === "mixed" ? value.trim() ? { ...drafts.deposits, [style.key]: value } : edit(drafts.deposits, style.key, "", "") : edit(drafts.deposits, style.key, saved, value) };
}
export const setUsual = (drafts: Drafts, savedCents: number, value: string): Drafts => ({ ...drafts, usual: toCents(value) === savedCents ? undefined : value });

/** Drops changes that the latest prices already have, and changes to prices that are gone. */
export function keepDrafts(styles: Style[], usualCents: number, drafts: Drafts): Drafts {
    let next: Drafts = NO_DRAFTS;
    for (const style of styles) {
        for (const cell of styleCells(style)) if (cell.key in drafts.prices) next = setPrice(next, cell, drafts.prices[cell.key]);
        if (style.key in drafts.deposits) next = setDeposit(next, style, drafts.deposits[style.key]);
    }
    return drafts.usual === undefined ? next : setUsual(next, usualCents, drafts.usual);
}

export function styleStatus(style: Style, drafts: Drafts) {
    const cells = styleCells(style);
    return { missing: cells.some(cell => !validPrice(priceOf(cell, drafts))), changed: style.key in drafts.deposits || cells.some(cell => cell.key in drafts.prices) };
}

/** "$120 – $300", or one price when they are all the same. Null without prices. */
export function rangeOf(values: string[]): string | null {
    const cents = values.filter(validPrice).map(toCents);
    if (!cents.length) return null;
    const low = `$${centsText(Math.min(...cents))}`, high = `$${centsText(Math.max(...cents))}`;
    return low === high ? low : `${low} – ${high}`;
}

/** The first thing that stops a save, with the field to go to. Only styles with changes are checked. */
export function findIssue(styles: Style[], drafts: Drafts): { style?: Style; field: string; message: string } | null {
    const touched = new Set(Object.keys(drafts.prices).map(key => key.split(":")[0]));
    for (const style of styles) {
        for (const cell of styleCells(style)) {
            if (!touched.has(`${cell.item.id}`) || validPrice(priceOf(cell, drafts))) continue;
            const where = [style.name, itemName(cell.item), cell.option && cell.label].filter(Boolean).join(", ");
            return { style, field: `price-${cell.key}`, message: priceOf(cell, drafts).trim() ? `${where} must be from $0.01 to $${MAX_PRICE.toLocaleString("en-US")}.` : `${where} needs a price.` };
        }
        const deposit = drafts.deposits[style.key]?.trim();
        if (deposit && !validDeposit(deposit)) return { style, field: "style-deposit", message: `The deposit for ${style.name} must be from $0 to $${MAX_DEPOSIT.toLocaleString("en-US")}.` };
    }
    return null;
}

/** An older size can still hold a second price that nobody sees any more. The server wants one back, so it gets the same one, or the regular price. */
export function secondPriceCents(item: BookingItem, regularCents: number, option?: LengthOption) {
    if (!item.foundationChoicesEnabled || item.knotlessPricingMode !== "SEPARATE") return undefined;
    return validPrice(option?.knotlessPrice ?? "") ? toCents(option!.knotlessPrice) : regularCents;
}

/** What the server needs to save the changed prices: every length of each size that has a change. */
export function priceChanges(styles: Style[], drafts: Drafts) {
    const touched = new Set(Object.keys(drafts.prices).map(key => key.split(":")[0]));
    return styles.flatMap(style => style.items).filter(item => touched.has(`${item.id}`)).map(item => {
        const cells = itemCells(item);
        return {
            serviceId: item.id!,
            version: item.version ?? 0,
            basePriceCents: isFixed(item) ? toCents(priceOf(cells[0], drafts)) : undefined,
            lengths: isFixed(item) ? [] : cells.map(({ option, ...cell }, displayOrder) => {
                const priceCents = toCents(priceOf({ option, ...cell }, drafts));
                return { lengthOptionId: option!.id, priceCents, knotlessPriceCents: secondPriceCents(item, priceCents, option), displayOrder };
            }),
        };
    });
}

/** The deposit of every size whose style has a new one. Saving prices gives a size a new version, so those come in. */
export function depositChanges(styles: Style[], drafts: Drafts, versions: ReadonlyMap<number, number>) {
    return styles.filter(style => style.key in drafts.deposits).flatMap(style => {
        const typed = drafts.deposits[style.key].trim();
        const depositCents = typed ? toCents(typed) : null;
        return style.items.filter(item => (item.depositOverrideCents ?? null) !== depositCents)
            .map(item => ({ serviceId: item.id!, version: versions.get(item.id!) ?? item.version ?? 0, depositCents }));
    });
}

export type Adjustment = { direction: 1 | -1; amount: string; unit: "dollars" | "percent"; round: boolean };

/** New prices for all these styles, or the reason they cannot be used. Missing prices are left alone. */
export function adjustPrices(styles: Style[], drafts: Drafts, { direction, amount, unit, round }: Adjustment): { drafts: Drafts; changed: number } | { problem: string } {
    const by = toCents(amount);
    if (!(by > 0)) return { problem: "Type an amount to see the new prices." };
    let next = drafts, changed = 0;
    for (const style of styles) for (const cell of styleCells(style)) {
        const before = priceOf(cell, drafts);
        if (!validPrice(before)) continue;
        const cents = toCents(before);
        const moved = cents + direction * (unit === "dollars" ? by : cents * by / 10_000);
        const after = centsText(round ? Math.round(moved / 500) * 500 : Math.round(moved));
        if (!validPrice(after)) return { problem: `This would take a ${style.name} price ${moved > cents ? `above $${MAX_PRICE.toLocaleString("en-US")}` : "to $0 or less"}.` };
        if (toCents(after) !== cents) changed++;
        next = setPrice(next, cell, after);
    }
    return { drafts: next, changed };
}

/** Styles that sell by length can get a new one. Sizes with one fixed price are left as they are. */
export const lengthItems = (style: Style) => hasLengths(style.items) ? sortItems(style.items.filter(item => !isFixed(item))) : [];

/* ---------- History ---------- */

export type HistoryEntry = { id: number; createdAt: string; serviceItemId?: number | null; serviceName: string; action: string; summary: string; changedBy?: string; batchId?: string | null; beforeValue?: string | null; afterValue?: string | null };
export type HistoryLine = { label: string; before?: string; after?: string };
export type HistoryGroup = { id: number; title: string; createdAt: string; changedBy?: string; lines: HistoryLine[] };

type Snapshot = { basePrice?: string; lengths?: { id: number; name: string; price: string }[] };
const readSnapshot = (text?: string | null): Snapshot | null => { try { return text ? JSON.parse(text) : null; } catch { return null; } };
const amount = (value?: string) => { const cents = toCents(value); return Number.isNaN(cents) ? "no price" : `$${centsText(cents)}`; };
const deposit = (value?: string | null) => value ? formatCents(Number(value)).replace(/\.00$/, "") : "the usual";

function historyLines(entry: HistoryEntry): HistoryLine[] {
    const size = styleTitle(entry.serviceName);
    if (entry.action === "DEFAULT_DEPOSIT_UPDATED") return [{ label: "Usual deposit", before: deposit(entry.beforeValue), after: deposit(entry.afterValue) }];
    if (entry.action === "DEPOSIT_UPDATED") return [{ label: "Deposit", before: deposit(entry.beforeValue), after: deposit(entry.afterValue) }];
    const before = readSnapshot(entry.beforeValue), after = readSnapshot(entry.afterValue);
    if (entry.action !== "PRICES_UPDATED" || !before || !after) return [{ label: `${size}: ${entry.summary}` }];
    if (!after.lengths?.length) return [{ label: size, before: amount(before.basePrice), after: amount(after.basePrice) }];
    return after.lengths.flatMap(length => {
        const old = before.lengths?.find(other => other.id === length.id);
        return old && toCents(old.price) !== toCents(length.price) ? [{ label: `${size}, ${lengthLabel(length.name)}`, before: amount(old.price), after: amount(length.price) }] : [];
    });
}

/** Changes saved together, listed once for each style. */
export function groupHistory(entries: HistoryEntry[], styles: Style[]): HistoryGroup[] {
    const names = new Map(styles.flatMap(style => style.items.map(item => [item.id, style] as const)));
    const groups = new Map<string, HistoryGroup>();
    for (const entry of entries) {
        const style = names.get(entry.serviceItemId ?? undefined);
        const title = style?.name ?? (entry.serviceItemId ? "Other" : "All styles");
        const key = `${entry.batchId ?? entry.id}|${style?.key ?? title}`;
        const group = groups.get(key) ?? { id: entry.id, title, createdAt: entry.createdAt, changedBy: entry.changedBy, lines: [] };
        for (const line of historyLines(entry)) if (!group.lines.some(other => other.label === line.label && other.before === line.before && other.after === line.after)) group.lines.push(line);
        groups.set(key, group);
    }
    return [...groups.values()].filter(group => group.lines.length > 0);
}
