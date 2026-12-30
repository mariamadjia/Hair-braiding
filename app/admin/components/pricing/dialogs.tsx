"use client";

import { useEffect, useState } from "react";
import { AdminAlert, AdminButton, AdminDialog, AdminEmptyState, AdminField, AdminLoadError, AdminLoading, AdminSegmented, notify } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { itemName } from "@/lib/price-table";
import { formatServerTime } from "@/lib/server-time";
import { adminUrl, errorText, type Send } from "../services/api";
import { centsText, sameName, toCents } from "../services/model";
import { adjustPrices, groupHistory, lengthItems, priceOf, rangeOf, secondPriceCents, styleCells, toGrid, validDeposit, validPrice, type Adjustment, type Drafts, type HistoryEntry, type HistoryGroup, type Style } from "./model";

/** A dollar amount. Clicking it selects the number, so typing replaces it. */
export function MoneyInput({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
    return <span className={`admin-money ${className}`}><input inputMode="decimal" autoComplete="off" className="admin-input" onFocus={event => event.currentTarget.select()} {...props} /></span>;
}

const OldNew = ({ label, before, after }: { label: string; before?: string | null; after?: string | null }) => (
    <li className="flex gap-3 px-3 py-2"><span className="min-w-0 flex-1">{label}</span>{after && <><s className="text-faint"><span className="sr-only">was </span>{before ?? "no price"}</s><span className="font-semibold"><span className="sr-only">now </span>{after}</span></>}</li>
);

export function RaiseDialog({ styles, style, category, drafts, onClose, onUse }: { styles: Style[]; style?: Style; category: { slug: string; name: string }; drafts: Drafts; onClose: () => void; onUse: (drafts: Drafts, changed: number) => void }) {
    const [scope, setScope] = useState<"style" | "category" | "all">(style ? "style" : "category");
    const [change, setChange] = useState<Adjustment>({ direction: 1, amount: "", unit: "dollars", round: true });
    const targets = scope === "style" && style ? [style] : scope === "category" ? styles.filter(other => other.categorySlug === category.slug) : styles;
    const result = adjustPrices(targets, drafts, change);
    const usable = "drafts" in result && result.changed > 0;
    const set = (next: Partial<Adjustment>) => setChange(current => ({ ...current, ...next }));

    return (
        <AdminDialog title="Raise or lower prices" description="Check the new prices first. Nothing is saved until you choose Save." onClose={onClose} onSubmit={event => { event.preventDefault(); if (usable) onUse(result.drafts, result.changed); }} bodyClassName="space-y-4" footer={<>
            <AdminButton type="button" onClick={onClose}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" disabled={!usable}>{"changed" in result && !result.changed ? "Nothing changes" : usable ? `Use ${plural(result.changed, "new price")}` : "Use new prices"}</AdminButton>
        </>}>
            <AdminField label="Which prices?"><select className="admin-input" value={scope} onChange={event => setScope(event.target.value as typeof scope)}>
                {style && <option value="style">{style.name} only</option>}
                <option value="category">All {category.name}</option>
                <option value="all">Every style</option>
            </select></AdminField>
            <div className="flex flex-wrap items-center gap-3">
                <AdminSegmented label="Raise or lower" options={[{ value: "1", label: "Raise" }, { value: "-1", label: "Lower" }]} value={`${change.direction}`} onChange={value => set({ direction: value === "1" ? 1 : -1 })} />
                <span>by</span>
                <input autoFocus aria-label="Amount" inputMode="decimal" autoComplete="off" className="admin-input !w-20 text-right" placeholder="10" value={change.amount} onChange={event => set({ amount: event.target.value.replace(/[$%\s]/g, "") })} />
                <AdminSegmented label="Dollars or percent" options={[{ value: "dollars", label: "Dollars" }, { value: "percent", label: "Percent" }]} value={change.unit} onChange={unit => set({ unit })} />
            </div>
            <label className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="size-4.5 accent-strong" checked={change.round} onChange={event => set({ round: event.target.checked })} />Round to the nearest $5</label>
            <div>
                <p className="admin-label">Old and new prices</p>
                {"problem" in result ? <p className="rounded-md border border-line px-3 py-2 text-soft">{result.problem}</p> : <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-md border border-line tabular-nums">
                    {targets.length === 1 && scope === "style"
                        ? toGrid(targets[0]).rows.flatMap((row, _, rows) => row.cells.map((cell, at) => { const columns = toGrid(targets[0]).columns; return cell && <OldNew key={cell.key} label={columns.length > 1 ? `${row.label}, ${columns[at]}` : row.label} before={rangeOf([priceOf(cell, drafts)])} after={rangeOf([priceOf(cell, result.drafts)]) ?? "no price"} />; }))
                        : targets.map(target => <OldNew key={target.key} label={target.name} before={rangeOf(styleCells(target).map(cell => priceOf(cell, drafts)))} after={rangeOf(styleCells(target).map(cell => priceOf(cell, result.drafts))) ?? "no price"} />)}
                </ul>}
            </div>
        </AdminDialog>
    );
}

export function UsualDepositDialog({ cents, onClose, onDone }: { cents: number; onClose: () => void; onDone: (value: string) => void }) {
    const [value, setValue] = useState(centsText(cents));
    const [error, setError] = useState("");
    return (
        <AdminDialog size="sm" title="Usual deposit" description="Used for every style without its own deposit." onClose={onClose} onSubmit={event => { event.preventDefault(); if (validDeposit(value)) onDone(value); else setError("Enter an amount from $0 to $1,000."); }} footer={<>
            <AdminButton type="button" onClick={onClose}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary">Done</AdminButton>
        </>}>
            <AdminField label="Amount in dollars" required error={error} hint="Enter 0 for no deposit."><MoneyInput autoFocus value={value} aria-invalid={Boolean(error)} onChange={event => { setValue(event.target.value); setError(""); }} /></AdminField>
            <p className="mt-4 text-soft">The deposit is held on the customer’s card when they request an appointment. It is charged when you approve and released when you deny. It is never more than the price of the appointment.</p>
        </AdminDialog>
    );
}

export function AddLengthDialog({ style, send, onClose, onAdded }: { style: Style; send: Send; onClose: () => void; onAdded: () => Promise<void> }) {
    const items = lengthItems(style);
    const [name, setName] = useState("");
    const [prices, setPrices] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async () => {
        const length = name.trim();
        if (!length) return setError("Enter a length name.");
        const taken = items.find(item => item.lengthOptions?.some(option => sameName(option.name, length)));
        if (taken) return setError(`${itemName(taken)} already has ${length}.`);
        const missing = items.find(item => !validPrice(prices[item.id!] ?? ""));
        if (missing) return setError(`Enter a price for ${itemName(missing)}.`);
        setBusy(true); setError("");
        try {
            await send("POST", adminUrl("/pricing/lengths"), {
                name: length,
                servicePrices: items.map(item => { const priceCents = toCents(prices[item.id!]); return { serviceId: item.id, version: item.version ?? 0, priceCents, knotlessPriceCents: secondPriceCents(item, priceCents) }; }),
            }, "The length could not be added. Try again.");
            notify(`${length} added to ${style.name}.`);
            await onAdded();
        } catch (cause) {
            setError(errorText(cause, "The length could not be added. Try again."));
            setBusy(false);
        }
    };

    return (
        <AdminDialog title="Add a length" description={`To ${plural(items.length, "size")} of ${style.name}. Customers see it right away.`} busy={busy} onClose={onClose} onSubmit={event => { event.preventDefault(); void submit(); }} bodyClassName="space-y-5" footer={<>
            <AdminButton type="button" disabled={busy} onClick={onClose}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={busy}>Add length</AdminButton>
        </>}>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            <AdminField label="Length name" required hint="For example, mid back."><input autoFocus maxLength={100} value={name} onChange={event => setName(event.target.value)} className="admin-input" /></AdminField>
            <fieldset>
                <legend className="admin-label">Price for each size<span className="admin-required" aria-hidden="true"> *</span></legend>
                <div className="divide-y divide-line rounded-md border border-line">{items.map(item => <label key={item.id} className="flex items-center gap-3 px-3 py-2"><span className="min-w-0 flex-1 font-medium">{itemName(item)}</span><MoneyInput value={prices[item.id!] ?? ""} onChange={event => { const { value } = event.target; setPrices(current => ({ ...current, [item.id!]: value })); }} /></label>)}</div>
            </fieldset>
        </AdminDialog>
    );
}

const SHOWN = 4;

function HistoryItem({ group }: { group: HistoryGroup }) {
    const [all, setAll] = useState(false);
    const lines = all ? group.lines : group.lines.slice(0, SHOWN);
    return (
        <li className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4"><p className="font-medium">{group.title}</p><p className="admin-meta">{formatServerTime(group.createdAt)}</p></div>
            <ul className="mt-0.5 text-soft tabular-nums">{lines.map((line, index) => <li key={index}>{line.label}{line.after && <>: <s className="text-faint">{line.before}</s> <span className="font-medium text-ink">{line.after}</span></>}</li>)}</ul>
            {group.lines.length > SHOWN && <button type="button" className="min-h-9 text-soft underline underline-offset-2" aria-expanded={all} onClick={() => setAll(value => !value)}>{all ? "Show fewer" : `Show all ${group.lines.length}`}</button>}
            {group.changedBy && <p className="admin-meta">By {group.changedBy}</p>}
        </li>
    );
}

export function HistoryDialog({ styles, send, onClose }: { styles: Style[]; send: Send; onClose: () => void }) {
    const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
    const [error, setError] = useState("");
    const load = () => {
        setError("");
        send<HistoryEntry[]>("GET", adminUrl("/pricing/history"), undefined, "The history could not be loaded.").then(list => setEntries(Array.isArray(list) ? list : []), cause => setError(errorText(cause, "The history could not be loaded.")));
    };
    useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
    const groups = groupHistory(entries ?? [], styles);
    return (
        <AdminDialog title="History" description="The latest price and deposit changes." onClose={onClose} footer={<AdminButton onClick={onClose}>Close</AdminButton>}>
            {error ? <AdminLoadError onRetry={load}>{error}</AdminLoadError> : !entries ? <AdminLoading label="Loading history…" /> : groups.length ? <ul className="divide-y divide-line">{groups.map(group => <HistoryItem key={group.id} group={group} />)}</ul> : <AdminEmptyState title="No changes yet" description="Price changes will be listed here." />}
        </AdminDialog>
    );
}
