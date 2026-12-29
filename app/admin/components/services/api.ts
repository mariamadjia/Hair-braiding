import { API_BASE_URL } from "@/lib/config/api";
import type { BookingItem } from "@/lib/booking-types";
import { findProblem, planSave, sameName, sharedDeposit, toCents, toItem, toSizeDraft, rebase, type StyleDetail, type StyleDraft } from "./model";

export class ServicesError extends Error {
    constructor(message: string, readonly status = 0) { super(message); }
}

export const errorText = (error: unknown, fallback: string) => error instanceof ServicesError ? error.message : fallback;

/** Some routes pass on the server's own answer as text inside "error". */
function serverMessage(payload: { error?: unknown; message?: unknown } | null): string | null {
    const text = [payload?.error, payload?.message].find((value): value is string => typeof value === "string" && Boolean(value.trim()));
    if (!text?.trim().startsWith("{")) return text ?? null;
    try { return serverMessage(JSON.parse(text)); } catch { return null; }
}

export type Send = <T = any>(method: string, url: string, body?: unknown, fallback?: string) => Promise<T>;

export function createSend(token: string): Send {
    return async (method, url, body, fallback = "This could not be saved. Try again.") => {
        const form = body instanceof FormData;
        let response: Response;
        try {
            response = await fetch(url, {
                method,
                headers: { Authorization: `Bearer ${token}`, ...(form ? {} : { "Content-Type": "application/json" }) },
                body: form ? body : body === undefined ? undefined : JSON.stringify(body),
                cache: "no-store",
                signal: AbortSignal.timeout(form ? 120_000 : 30_000),
            });
        } catch (error) {
            const slow = error instanceof DOMException && error.name === "TimeoutError";
            throw new ServicesError(slow ? "This took too long. Check your connection and try again." : "Check your connection and try again.");
        }
        const payload = await response.json().catch(() => null);
        if (response.ok) return payload;
        const { status } = response;
        const message = status === 401 || status === 403 ? "You have been signed out. Sign in again."
            : status === 413 ? "This photo is too large. Use a smaller one."
            : status === 415 ? "Use a JPG, PNG or WebP photo."
            : status >= 500 ? null : serverMessage(payload);
        throw new ServicesError(message ?? fallback, status);
    };
}

export const adminUrl = (path: string) => `/api/admin${path}`;
export const backendUrl = (path: string) => `${API_BASE_URL}${path}`;

export const STALE = 409;
const stale = (name: string) => new ServicesError(`“${name}” was changed in another window. Show the latest prices, then make your change again.`, STALE);

export type SaveResult = { error?: ServicesError; draft: StyleDraft; detail?: StyleDetail };

/**
 * Saves one style. Amounts go together in one step, so they are all saved or none are. Sizes with other
 * changes are saved one by one. If a later step fails, the draft says what is still left to save.
 */
export async function saveStyle({ send, loadDetail, categorySlug, style, original, draft }: {
    send: Send;
    loadDetail: () => Promise<StyleDetail>;
    categorySlug: string;
    style: { id: number; slug: string };
    original: StyleDraft;
    draft: StyleDraft;
}): Promise<SaveResult> {
    const plan = planSave(original, draft);
    const problem = findProblem(draft, plan);
    if (problem) return { draft, error: new ServicesError(problem.message) };

    let current = draft;
    let wrote = false;
    const itemsUrl = adminUrl(`/categories/${categorySlug}/subcategories/${style.slug}/items`);
    const typed = draft.deposit.trim();
    const before = sharedDeposit(original.sizes);
    const depositCents = plan.deposit ? (typed ? toCents(typed) : null) : before === "mixed" ? null : before;

    try {
        const latest = await loadDetail();
        for (const size of [...plan.prices, ...plan.whole]) {
            if (!size.id) continue;
            const found = latest.items.find(item => item.id === size.id);
            if (!found || (found.version ?? 0) !== (size.version ?? 0)) throw stale(size.name);
        }

        if (plan.prices.length) {
            await send("PATCH", adminUrl("/pricing/prices"), { changes: plan.prices.map(size => ({
                serviceId: size.id,
                version: size.version ?? 0,
                ...(size.pricingMode === "FIXED" ? { basePriceCents: toCents(size.price), lengths: [] } : { lengths: size.lengths.map((length, displayOrder) => ({ lengthOptionId: length.id, priceCents: toCents(length.price), displayOrder })) }),
            })) }, "The prices could not be saved. Try again.");
            wrote = true;
        }

        for (const size of plan.whole) {
            const item = toItem(size);
            const fallback = `“${item.name}” could not be saved. Try again.`;
            let saved: BookingItem | undefined;
            if (size.id) saved = await send("PUT", itemsUrl, { item, itemId: size.id, subcategoryId: style.id }, fallback);
            else saved = await send("POST", itemsUrl, { ...item, depositOverrideCents: depositCents, displayOrder: current.sizes.indexOf(size), subcategoryId: style.id }, fallback);
            wrote = true;
            if (!saved?.id) saved = (await loadDetail()).items.find(other => size.id ? other.id === size.id : sameName(other.name, item.name));
            if (!saved) throw new ServicesError(`“${item.name}” was saved, but the page could not be updated. Reload the page.`);
            const next = toSizeDraft(saved, size.key);
            current = { ...current, sizes: current.sizes.map(other => other.key === size.key ? next : other) };
        }

        if (plan.deposit) {
            const items = (await loadDetail()).items.filter(item => item.id && (item.depositOverrideCents ?? null) !== depositCents);
            if (items.length) {
                const settings = await send("GET", adminUrl("/pricing/deposits"), undefined, "The deposit could not be saved. Try again.");
                await send("PUT", adminUrl("/pricing/deposits"), {
                    version: settings.version,
                    defaultDepositCents: settings.defaultDepositCents,
                    overrides: items.map(item => ({ serviceId: item.id, version: item.version ?? 0, depositCents })),
                }, "The deposit could not be saved. Try again.");
                wrote = true;
            }
            current = { ...current, depositTouched: false };
        }

        let detail = await loadDetail();
        // A new size takes its place in the list only now that the server knows it.
        const serverOrder = toDraftOrder(detail.items);
        const wanted = current.sizes.map(size => size.id!).filter(id => serverOrder.includes(id));
        const order = [...wanted, ...serverOrder.filter(id => !wanted.includes(id))];
        if (order.some((id, index) => id !== serverOrder[index])) {
            await send("PUT", adminUrl("/services/reorder"), { serviceIds: order }, "The order of the sizes could not be saved. Try again.");
            wrote = true;
            detail = await loadDetail();
        }
        return { draft: current, detail };
    } catch (cause) {
        const error = cause instanceof ServicesError ? cause : new ServicesError("The style could not be saved. Try again.");
        if (!wrote) return { draft: current, error };
        const detail = await loadDetail().catch(() => undefined);
        return {
            draft: detail ? rebase(original, current, detail.items) : current,
            detail,
            error: new ServicesError(`Some changes were saved, but not all. ${error.message}`, error.status),
        };
    }
}

const toDraftOrder = (items: readonly BookingItem[]) => [...items].filter(item => item.id).sort((a, b) => (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER)).map(item => item.id!);
