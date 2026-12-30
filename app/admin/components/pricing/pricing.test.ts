import { describe, expect, it, vi } from "vitest";
import type { BookingItem } from "@/lib/booking-types";
import { ServicesError, type Send } from "../services/api";
import { savePricing } from "./api";
import { adjustPrices, findIssue, groupHistory, keepDrafts, NO_DRAFTS, priceChanges, rangeOf, savedDeposit, setDeposit, setPrice, setUsual, styleCells, styleStatus, toGrid, toStyles, type Style } from "./model";

const item = (id: number, name: string, prices: Record<string, string> | string, extra: Partial<BookingItem> = {}): BookingItem => ({
    id, name, version: 3, price: typeof prices === "string" ? prices : "", description: "", displayOrder: id, depositOverrideCents: null,
    lengthOptions: typeof prices === "string" ? [] : Object.entries(prices).map(([length, price], index) => ({ id: id * 10 + index, name: length, price, displayOrder: index })), ...extra,
});
const style = (...items: BookingItem[]): Style => ({ key: "box/knotless", name: "Knotless", categorySlug: "box", categoryName: "Box Braids", items });
const knotless = () => style(item(1, "Small", { Waist: "$370.00", "Arm Pit": "260" }), item(2, "Jumbo", { Armpit: "125" }));
const labels = (value: Style) => { const { heading, columns, rows } = toGrid(value); return { heading, columns, rows: rows.map(row => [row.label, ...row.cells.map(cell => cell?.key ?? null)]) }; };

describe("price grid", () => {
    it("is laid out like the customer's table and keeps missing prices", () => {
        expect(labels(style(item(1, "Small", { Waist: "370", "Arm Pit": "" }), item(2, "Jumbo", { Armpit: "125" })))).toEqual({ heading: "Length", columns: ["Jumbo", "Small"], rows: [["Armpit", "2:20", "1:11"], ["Waist", null, "1:10"]] });
    });
    it("never hides a price", () => {
        const layouts = [
            style(item(1, "Miracle Weaves", "250")),
            style(item(1, "Small", "100"), item(2, "Medium", { Waist: "1", Hip: "2" })),
            style(item(1, "Small", { Waist: "1", waist: "2" }), item(2, "Medium", { Waist: "3" })),
            style(item(1, "2 Feed-In", { "Bra strap": "80", Waist: "100" }), item(2, "4 Feed-In", { "Bra strap": "90", Waist: "110" })),
            style(item(1, "Medium", { "Man Bun": "1" }), item(2, "Small", { "Whole Head": "2" })),
        ];
        for (const value of layouts) expect(toGrid(value).rows.flatMap(row => row.cells).filter(Boolean).map(cell => cell!.key).sort()).toEqual(styleCells(value).map(cell => cell.key).sort());
        expect(labels(layouts[0]).rows).toEqual([["Miracle Weaves", "1"]]);
        expect(labels(layouts[3]).columns).toEqual(["Bra strap", "Waist"]);
    });
    it("does not list a size twice when the category repeats it", () => {
        const small = item(1, "Small", "100");
        expect(toStyles({ defaultBookingUrl: "", categories: [{ name: "Box", slug: "box", items: [small, item(9, "Extra", "5")], subcategories: [{ name: "Knotless", slug: "knotless", items: [small] }, { name: "Empty", slug: "empty", items: [] }] }] }).map(entry => [entry.key, entry.items.map(other => other.id)])).toEqual([["box/", [9]], ["box/knotless", [1]]]);
    });
});

describe("changes", () => {
    it("forgets a price that is typed back", () => {
        const [cell] = styleCells(knotless());
        const changed = setPrice(NO_DRAFTS, cell, "380");
        expect(changed.prices).toEqual({ "1:10": "380" });
        expect(setPrice(changed, cell, "370.00")).toEqual(NO_DRAFTS);
    });
    it("sends every length of a changed size and nothing else", () => {
        const value = knotless();
        expect(priceChanges([value], setPrice(NO_DRAFTS, styleCells(value)[0], "$380.50"))).toEqual([{ serviceId: 1, version: 3, basePriceCents: undefined, lengths: [{ lengthOptionId: 10, priceCents: 38050, knotlessPriceCents: undefined, displayOrder: 0 }, { lengthOptionId: 11, priceCents: 26000, knotlessPriceCents: undefined, displayOrder: 1 }] }]);
        const old = style(item(5, "Small", { Waist: "100" }, { foundationChoicesEnabled: true, knotlessPricingMode: "SEPARATE" }));
        expect(priceChanges([old], setPrice(NO_DRAFTS, styleCells(old)[0], "110"))[0].lengths[0].knotlessPriceCents).toBe(11000);
    });
    it("stops a save only for sizes that were touched", () => {
        const value = style(item(1, "Small", { Waist: "370" }), item(2, "Jumbo", { Waist: "" }));
        const [small, jumbo] = styleCells(value);
        expect(styleStatus(value, NO_DRAFTS)).toEqual({ missing: true, changed: false });
        expect(findIssue([value], setPrice(NO_DRAFTS, small, "380"))).toBeNull();
        expect(findIssue([value], setPrice(NO_DRAFTS, small, ""))?.message).toBe("Knotless, Small, Waist needs a price.");
        expect(findIssue([value], setPrice(NO_DRAFTS, jumbo, "20000"))?.field).toBe("price-2:20");
        expect(findIssue([value], setDeposit(NO_DRAFTS, value, "5000"))?.field).toBe("style-deposit");
    });
    it("keeps typed prices when the latest ones arrive", () => {
        const [first, second] = styleCells(knotless());
        const drafts = setUsual(setPrice(setPrice(NO_DRAFTS, first, "380"), second, "270"), 5000, "60");
        const latest = style(item(1, "Small", { Waist: "380", "Arm Pit": "265" }));
        expect(keepDrafts([latest], 5000, drafts)).toEqual({ prices: { "1:11": "270" }, deposits: {}, usual: "60" });
    });
    it("has one deposit for all sizes, also when they differed", () => {
        const mixed = style(item(1, "Small", "100", { depositOverrideCents: 6000 }), item(2, "Large", "90"));
        expect(savedDeposit(mixed)).toBe("mixed");
        expect(setDeposit(NO_DRAFTS, mixed, "").deposits).toEqual({});
        expect(setDeposit(NO_DRAFTS, mixed, "50").deposits).toEqual({ "box/knotless": "50" });
        const own = style(item(1, "Small", "100", { depositOverrideCents: 6000 }));
        expect(setDeposit(NO_DRAFTS, own, "").deposits).toEqual({ "box/knotless": "" });
        expect(setDeposit(NO_DRAFTS, own, "60.00").deposits).toEqual({});
    });
});

describe("raise or lower", () => {
    const value = style(item(1, "Small", { Waist: "93", Hip: "" }));
    const run = (amount: string, extra = {}) => adjustPrices([value], NO_DRAFTS, { direction: 1, amount, unit: "dollars", round: false, ...extra });
    it("moves prices by dollars or percent, and leaves missing ones", () => {
        expect(run("10")).toEqual({ changed: 1, drafts: { prices: { "1:10": "103" }, deposits: {} } });
        expect(run("5", { unit: "percent" })).toMatchObject({ drafts: { prices: { "1:10": "97.65" } } });
        expect(run("5", { unit: "percent", round: true })).toMatchObject({ drafts: { prices: { "1:10": "100" } } });
        expect(run("10", { direction: -1, round: true })).toMatchObject({ drafts: { prices: { "1:10": "85" } } });
    });
    it("refuses prices that cannot be saved", () => {
        for (const [amount, extra] of [["", {}], ["0", {}], ["93", { direction: -1 }], ["9950", {}]] as const) expect(run(amount, extra)).toHaveProperty("problem");
    });
    it("shows one price or a range", () => {
        expect([rangeOf(["100", "", "520.50"]), rangeOf(["100", "100.00"]), rangeOf([""])]).toEqual(["$100 – $520.50", "$100", null]);
    });
});

describe("saving", () => {
    const value = knotless();
    const drafts = setDeposit(setPrice(NO_DRAFTS, styleCells(value)[0], "380"), value, "60");
    const settings = { defaultDepositCents: 5000, version: 8 };
    it("saves prices, then deposits with the new version of each size", async () => {
        const send = vi.fn(async (method: string) => method === "PATCH" ? [{ id: 1, version: 4 }] : {});
        expect(await savePricing(send as Send, [value], settings, drafts)).toEqual({ pricesSaved: true });
        expect(send.mock.calls.map(call => call[0])).toEqual(["PATCH", "PUT"]);
        expect((send.mock.calls[1] as unknown[])[2]).toEqual({ version: 8, defaultDepositCents: 5000, overrides: [{ serviceId: 1, version: 4, depositCents: 6000 }, { serviceId: 2, version: 3, depositCents: 6000 }] });
    });
    it("only sends what changed", async () => {
        const send = vi.fn(async () => ({}));
        await savePricing(send as unknown as Send, [value], settings, setUsual(NO_DRAFTS, 5000, "0"));
        expect(send.mock.calls).toEqual([["PUT", "/api/admin/pricing/deposits", { version: 8, defaultDepositCents: 0, overrides: [] }, expect.any(String)]]);
    });
    it("says so when only the prices were saved", async () => {
        const send = (async (method: string) => { if (method === "PUT") throw new ServicesError("No.", 409); return []; }) as unknown as Send;
        const result = await savePricing(send, [value], settings, drafts);
        expect(result).toMatchObject({ pricesSaved: true, error: { status: 409 } });
        expect(result.error?.message).toMatch(/^The prices were saved, but the deposits were not\. Someone else/);
    });
});

describe("history", () => {
    const snapshot = (...prices: string[]) => JSON.stringify({ basePrice: "", lengths: prices.map((price, id) => ({ id, name: ["Waist", "Arm Pit"][id], price })) });
    const entry = { createdAt: "2026-12-29T10:00:00", changedBy: "owner", batchId: "a" };
    it("shows old and new prices once for each style", () => {
        const groups = groupHistory([
            { ...entry, id: 1, serviceItemId: 1, serviceName: "Small", action: "PRICES_UPDATED", summary: "Pricing updated", beforeValue: snapshot("370.00", "260"), afterValue: snapshot("380.00", "260.00") },
            { ...entry, id: 2, serviceItemId: 1, serviceName: "Small", action: "DEPOSIT_UPDATED", summary: "", beforeValue: null, afterValue: "6000" },
            { ...entry, id: 3, serviceItemId: 2, serviceName: "Jumbo", action: "DEPOSIT_UPDATED", summary: "", beforeValue: null, afterValue: "6000" },
            { ...entry, id: 4, serviceName: "All services", action: "DEFAULT_DEPOSIT_UPDATED", summary: "", beforeValue: "5000", afterValue: "5550" },
            { ...entry, id: 5, batchId: null, serviceItemId: 77, serviceName: "Gone", action: "PRICES_UPDATED", summary: "Pricing updated for Gone", beforeValue: "broken{", afterValue: "x" },
        ], [knotless()]);
        expect(groups.map(group => [group.title, group.lines])).toEqual([
            ["Knotless", [{ label: "Small, Waist", before: "$370", after: "$380" }, { label: "Deposit", before: "the usual", after: "$60" }]],
            ["All styles", [{ label: "Usual deposit", before: "$50", after: "$55.50" }]],
            ["Other", [{ label: "Gone: Pricing updated for Gone" }]],
        ]);
    });
});
