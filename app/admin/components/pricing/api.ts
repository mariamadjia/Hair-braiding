import type { CategoriesData } from "@/lib/booking-types";
import { adminUrl, ServicesError, STALE, type Send } from "../services/api";
import { toCents } from "../services/model";
import { depositChanges, priceChanges, type Drafts, type Style } from "./model";

export type DepositSettings = { defaultDepositCents: number; version: number };

export async function loadPricing(send: Send): Promise<{ data: CategoriesData; deposits: DepositSettings }> {
    const [data, deposits] = await Promise.all([
        send<CategoriesData>("GET", adminUrl("/categories"), undefined, "The prices could not be loaded."),
        send<DepositSettings>("GET", adminUrl("/pricing/deposits"), undefined, "The deposits could not be loaded."),
    ]);
    return { data, deposits: { defaultDepositCents: deposits.defaultDepositCents, version: deposits.version ?? 0 } };
}

/** Saves the prices together, then the deposits together. Says what was saved if the second step fails. */
export async function savePricing(send: Send, styles: Style[], deposits: DepositSettings, drafts: Drafts): Promise<{ pricesSaved: boolean; error?: ServicesError }> {
    let pricesSaved = false;
    try {
        const versions = new Map<number, number>();
        const changes = priceChanges(styles, drafts);
        if (changes.length) {
            const saved = await send<{ id: number; version?: number }[]>("PATCH", adminUrl("/pricing/prices"), { changes }, "The prices could not be saved. Try again.");
            pricesSaved = true;
            if (Array.isArray(saved)) for (const item of saved) if (item.version !== undefined) versions.set(item.id, item.version);
        }
        const overrides = depositChanges(styles, drafts, versions);
        if (overrides.length || drafts.usual !== undefined) {
            await send("PUT", adminUrl("/pricing/deposits"), {
                version: deposits.version,
                defaultDepositCents: drafts.usual === undefined ? deposits.defaultDepositCents : toCents(drafts.usual),
                overrides,
            }, "The deposits could not be saved. Try again.");
        }
        return { pricesSaved };
    } catch (cause) {
        const error = cause instanceof ServicesError ? cause : new ServicesError("The prices could not be saved. Try again.");
        const message = error.status === STALE ? "Someone else changed these at the same time. You now see the latest ones, with your changes marked. Check them, then save again." : error.message;
        return { pricesSaved, error: new ServicesError(pricesSaved ? `The prices were saved, but the deposits were not. ${message}` : message, error.status) };
    }
}
