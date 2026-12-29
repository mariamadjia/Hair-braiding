import { describe, expect, it, vi } from "vitest";
import type { BookingItem } from "@/lib/booking-types";
import { saveStyle, ServicesError, type Send } from "./api";
import { findProblem, hasChanges, insertLength, lengthColumns, newLength, planSave, rebase, styleIssues, toCents, toDraft, toItem, toSizeDraft, type StyleDetail, type StyleDraft } from "./model";

const item = (id: number, name: string, prices: Record<string, string>, extra: Partial<BookingItem> = {}): BookingItem => ({
    id, name, version: 1, price: "", description: "Neat parts", pricingMode: "BY_LENGTH", displayOrder: id - 1, depositOverrideCents: null,
    lengthOptions: Object.entries(prices).map(([length, price], index) => ({ id: id * 10 + index, name: length, price, notes: "$50.00 deposit required", displayOrder: index })),
    ...extra,
});
const items = () => [item(1, "Small", { Waist: "$240", Hip: "$260.50" }), item(2, "Large", { Waist: "160" })];
const setPrice = (draft: StyleDraft, size: number, length: number, price: string): StyleDraft => ({ ...draft, sizes: draft.sizes.map((entry, at) => at !== size ? entry : { ...entry, lengths: entry.lengths.map((option, index) => index === length ? { ...option, price } : option) }) });

describe("style prices", () => {
    it("reads typed amounts", () => {
        expect(["120", "$1,200.50", "0", " 45 "].map(toCents)).toEqual([12000, 120050, 0, 4500]);
        for (const wrong of ["", "abc", "-5", "1.234", "12e3"]) expect(toCents(wrong)).toBeNaN();
    });

    it("lines up lengths that only some sizes offer", () => {
        const draft = toDraft([item(1, "Small", { Shoulder: "1", Waist: "1" }), item(2, "Medium", { Shoulder: "1", "Mid back": "1", waist: "1", Hip: "1" })]);
        expect(lengthColumns(draft.sizes)).toEqual(["Shoulder", "Mid back", "Waist", "Hip"]);
        const added = insertLength(draft.sizes[0], newLength("Mid back", draft, 5000), lengthColumns(draft.sizes));
        expect(added.lengths.map(length => length.name)).toEqual(["Shoulder", "Mid back", "Waist"]);
    });

    it("notices real changes only", () => {
        const draft = toDraft(items());
        expect(hasChanges(planSave(draft, draft))).toBe(false);
        expect(hasChanges(planSave(draft, setPrice(draft, 0, 0, "240.00")))).toBe(false);
        const priced = planSave(draft, setPrice(draft, 0, 0, "250"));
        expect([priced.prices.length, priced.whole.length]).toEqual([1, 0]);
        expect(planSave(draft, { ...draft, sizes: [...draft.sizes].reverse() }).order).toBe(true);
        expect(planSave(draft, { ...draft, sizes: draft.sizes.slice(1) }).order).toBe(false);
    });

    it("points at the first wrong amount", () => {
        const draft = toDraft(items());
        const check = (next: StyleDraft) => findProblem(next, planSave(draft, next));
        expect(check(setPrice(draft, 1, 0, "0"))).toMatchObject({ field: "price-size-2-length-20", message: "Large, Waist: enter a price above $0, up to $10,000." });
        expect(check(setPrice(draft, 1, 0, "10001"))).not.toBeNull();
        expect(check(setPrice(draft, 1, 0, "10000"))).toBeNull();
        expect(check({ ...draft, deposit: "1001", depositTouched: true })?.field).toBe("style-deposit");
        expect(check({ ...draft, deposit: "0", depositTouched: true })).toBeNull();
    });

    it("never offers regular or knotless, and keeps everything else", () => {
        const old = item(1, "Small", { Waist: "240" }, { foundationChoicesEnabled: true, knotlessPricingMode: "SEPARATE", sizeGuideKey: "small", hairTextures: ["Deep wave"], durationMinutes: 300 });
        const saved = toItem(toSizeDraft(old));
        expect(saved).toMatchObject({ foundationChoicesEnabled: false, knotlessPricingMode: "ADJUSTMENT", sizeGuideKey: "small", hairTextures: ["Deep wave"], durationMinutes: 300 });
        expect(saved.lengthOptions).toEqual([{ id: 10, name: "Waist", price: "240", knotlessPrice: "", notes: "$50.00 deposit required", displayOrder: 0 }]);
        expect(saved).not.toHaveProperty("key");
        const original = toDraft([old]);
        expect(planSave(original, setPrice(original, 0, 0, "250")).whole).toHaveLength(1);
    });

    it("keeps typed prices when something else is saved meanwhile", () => {
        const original = toDraft(items());
        const fresh = items().map(entry => ({ ...entry, version: 5, notes: "new" }));
        const next = rebase(original, setPrice(original, 0, 0, "250"), fresh);
        expect(next.sizes[0].lengths[0].price).toBe("250");
        expect(next.sizes.map(size => size.version)).toEqual([5, 5]);
        expect(next.sizes[1].notes).toBe("new");
    });

    it("asks for a photo and a size, never for size photos", () => {
        const style = { id: 1, name: "Boho", slug: "boho" };
        expect(styleIssues({ ...style, items: [] }, new Map())).toEqual(["No sizes yet", "No photo yet"]);
        expect(styleIssues({ ...style, items: items(), image: "a.webp" }, new Map())).toEqual([]);
        expect(styleIssues({ ...style, items: items() }, null)).toEqual([]);
    });
});

/** A small stand-in for the server. */
function server(start: BookingItem[], failOn?: (method: string, url: string) => boolean) {
    let saved = structuredClone(start);
    const calls: { method: string; url: string; body: any }[] = [];
    const send = vi.fn(async (method: string, url: string, body?: any) => {
        if (method !== "GET") calls.push({ method, url, body: structuredClone(body) });
        if (failOn?.(method, url)) throw new ServicesError("No connection.");
        if (url.endsWith("/pricing/deposits")) {
            if (method === "GET") return { version: 7, defaultDepositCents: 5000, overrides: [] };
            for (const change of body.overrides) saved = saved.map(entry => entry.id === change.serviceId ? { ...entry, version: entry.version! + 1, depositOverrideCents: change.depositCents } : entry);
        }
        if (method === "PATCH") for (const change of body.changes) saved = saved.map(entry => entry.id !== change.serviceId ? entry : { ...entry, version: entry.version! + 1, lengthOptions: entry.lengthOptions!.map(option => ({ ...option, price: String(change.lengths.find((length: any) => length.lengthOptionId === option.id).priceCents / 100) })) });
        if (method === "PUT" && url.endsWith("/items")) { saved = saved.map(entry => entry.id === body.itemId ? { ...body.item, version: entry.version! + 1 } : entry); return saved.find(entry => entry.id === body.itemId); }
        if (method === "POST") { const created = { ...body, id: 90 + saved.length, version: 0, lengthOptions: body.lengthOptions.map((option: any, index: number) => ({ ...option, id: 900 + index })) }; saved.push(created); return created; }
        if (url.endsWith("/services/reorder")) saved = saved.map(entry => ({ ...entry, displayOrder: body.serviceIds.indexOf(entry.id) }));
        return { success: true };
    });
    return { calls, items: () => saved, set: (next: BookingItem[]) => { saved = next; }, send: send as unknown as Send, loadDetail: async () => ({ id: 5, name: "Boho", slug: "boho", items: structuredClone(saved) }) as StyleDetail };
}
const save = (backend: ReturnType<typeof server>, original: StyleDraft, draft: StyleDraft) => saveStyle({ ...backend, categorySlug: "braids", style: { id: 5, slug: "boho" }, original, draft });
const newSize = (draft: StyleDraft, name: string) => ({ ...toSizeDraft(item(0, name, {}), "new"), id: undefined, version: undefined, lengths: [{ ...newLength("Waist", draft, 5000), price: "99" }] });

describe("saving a style", () => {
    it("saves prices together in one step", async () => {
        const backend = server(items());
        const original = toDraft(items());
        const result = await save(backend, original, setPrice(setPrice(original, 0, 1, "275.50"), 1, 0, "170"));
        expect(result.error).toBeUndefined();
        expect(backend.calls).toHaveLength(1);
        expect(backend.calls[0].body.changes[0]).toEqual({ serviceId: 1, version: 1, lengths: [{ lengthOptionId: 10, priceCents: 24000, displayOrder: 0 }, { lengthOptionId: 11, priceCents: 27550, displayOrder: 1 }] });
    });

    it("gives every size the same deposit, or the salon default when empty", async () => {
        const backend = server([item(1, "Small", { Waist: "240" }, { depositOverrideCents: 7500 }), item(2, "Large", { Waist: "160" })]);
        const original = toDraft(backend.items());
        expect(original.deposit).toBe("");
        await save(backend, original, { ...original, deposit: "60", depositTouched: true });
        expect(backend.calls[0].body).toEqual({ version: 7, defaultDepositCents: 5000, overrides: [{ serviceId: 1, version: 1, depositCents: 6000 }, { serviceId: 2, version: 1, depositCents: 6000 }] });
        const next = toDraft(backend.items());
        expect(next.deposit).toBe("60");
        await save(backend, next, { ...next, deposit: "", depositTouched: true });
        expect(backend.items().map(entry => entry.depositOverrideCents)).toEqual([null, null]);
    });

    it("adds a new size with the style's deposit, in its place", async () => {
        const start = items().map(entry => ({ ...entry, depositOverrideCents: 7500 }));
        const backend = server(start);
        const original = toDraft(start);
        const result = await save(backend, original, { ...original, sizes: [original.sizes[0], newSize(original, "Medium"), original.sizes[1]] });
        expect(backend.calls.map(call => `${call.method} ${call.url.split("/").pop()}`)).toEqual(["POST items", "PUT reorder"]);
        expect(backend.calls[0].body).toMatchObject({ name: "Medium", depositOverrideCents: 7500, subcategoryId: 5 });
        expect(toDraft(result.detail!.items).sizes.map(size => size.name)).toEqual(["Small", "Medium", "Large"]);
    });

    it("refuses to overwrite a change made in another window", async () => {
        const backend = server(items());
        const original = toDraft(items());
        backend.set(items().map(entry => ({ ...entry, version: 2 })));
        const result = await save(backend, original, setPrice(original, 0, 0, "250"));
        expect(result.error?.message).toContain("changed in another window");
        expect(backend.calls).toEqual([]);
    });

    it("does not add a size twice when a later step fails and is tried again", async () => {
        let broken = true;
        const backend = server(items(), (method, url) => broken && method === "PUT" && url.endsWith("/deposits"));
        const original = toDraft(items());
        const first = await save(backend, original, { ...original, deposit: "80", depositTouched: true, sizes: [...original.sizes, newSize(original, "Jumbo")] });
        expect(first.error?.message).toContain("Some changes were saved, but not all.");
        broken = false;
        const second = await save(backend, toDraft(first.detail!.items), first.draft);
        expect(second.error).toBeUndefined();
        expect(backend.items().map(entry => [entry.name, entry.depositOverrideCents])).toEqual([["Small", 8000], ["Large", 8000], ["Jumbo", 8000]]);
        expect(backend.calls.filter(call => call.method === "POST")).toHaveLength(1);
    });
});
