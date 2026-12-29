"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Plus } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminDialog, AdminField, AdminIconButton, AdminLoadError, AdminLoading, AdminSearch, confirmAction, confirmDiscard, notify } from "@/components/admin/AdminUI";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import type { BookingAddOn, BookingItem } from "@/lib/booking-types";
import { plural } from "@/lib/admin-format";
import { backendUrl, errorText, type Send } from "./api";
import { centsText, toCents } from "./model";

type Where = Pick<BookingAddOn, "active" | "allSizes" | "allLengths" | "serviceItemIds" | "lengthOptionIds">;
type Form = Where & Pick<BookingAddOn, "name" | "pricingMode"> & { description: string; price: string; raise: boolean; deposit: string; styleIds: number[] };
type Style = { id: number; name: string };

const EVERYWHERE: Where = { active: true, allSizes: true, allLengths: true, serviceItemIds: [], lengthOptionIds: [] };
const priceOf = (addOn: BookingAddOn) => `${addOn.pricingMode === "STARTING_AT" ? "From " : ""}$${centsText(addOn.priceCents)}`;
const whereText = (where: Where) => where.allSizes && where.allLengths ? "All sizes and lengths" : `${where.allSizes ? "All sizes" : plural(where.serviceItemIds.length, "size")}, ${where.allLengths ? "all lengths" : plural(where.lengthOptionIds.length, "length")}`;
const whereProblem = (where: Where) => !where.allSizes && !where.serviceItemIds.length ? "Choose at least one size." : !where.allLengths && !where.lengthOptionIds.length ? "Choose at least one length." : "";
const pickWhere = ({ active, allSizes, allLengths, serviceItemIds, lengthOptionIds }: Where): Where => ({ active, allSizes, allLengths, serviceItemIds: allSizes ? [] : serviceItemIds, lengthOptionIds: allLengths ? [] : lengthOptionIds });
const url = (path = "") => backendUrl(`/api/admin/add-ons${path}`);

/** The extras of one style. Each change here is saved on its own. */
export function AddOns({ send, style, items, styles }: { send: Send; style: Style; /** The sizes that are already saved. */ items: BookingItem[]; styles: Style[] }) {
    const [addOns, setAddOns] = useState<BookingAddOn[] | null>(null);
    const [failed, setFailed] = useState("");
    const [error, setError] = useState("");
    const [ordering, setOrdering] = useState(false);
    const [savingOrder, setSavingOrder] = useState(false);
    const [choosing, setChoosing] = useState(false);
    const [assigning, setAssigning] = useState<BookingAddOn | null>(null);
    const [editing, setEditing] = useState<BookingAddOn | "new" | null>(null);

    const load = async () => {
        setFailed("");
        try { setAddOns(await send("GET", url(`/subcategory/${style.id}`), undefined, "The add-ons could not be loaded.")); }
        catch (cause) { setFailed(errorText(cause, "The add-ons could not be loaded.")); }
    };
    useEffect(() => { void load(); }, [style.id]);

    const reorder = async (next: BookingAddOn[]) => {
        const previous = addOns;
        setAddOns(next); setError(""); setSavingOrder(true);
        try { await send("POST", url(`/subcategory/${style.id}/reorder`), next.map(addOn => addOn.assignmentId)); notify("Order saved."); }
        catch { setAddOns(previous); setError("The new order could not be saved, so the old order is back."); }
        finally { setSavingOrder(false); }
    };
    const move = (index: number, by: number) => {
        const next = [...addOns!];
        next.splice(index + by, 0, next.splice(index, 1)[0]);
        void reorder(next);
    };
    const saved = async (message: string) => { setEditing(null); setAssigning(null); await load(); notify(message); };

    return (
        <section>
            <div className="flex items-center justify-between gap-3">
                <h3 className="admin-subtitle">Add-ons</h3>
                {ordering ? <AdminButton size="sm" variant="primary" onClick={() => setOrdering(false)}>Done</AdminButton>
                    : (addOns?.length ?? 0) > 1 && <button type="button" className="admin-link text-xs" onClick={() => setOrdering(true)} aria-label="Change the order of add-ons">Change order</button>}
            </div>
            {error && <AdminAlert tone="error" className="mt-2" onDismiss={() => setError("")}>{error}</AdminAlert>}
            {failed ? <div className="mt-2"><AdminLoadError onRetry={() => void load()}>{failed}</AdminLoadError></div>
                : !addOns ? <AdminLoading label="Loading add-ons…" className="!py-5" />
                : !addOns.length ? <p className="mb-3 mt-1 text-soft">Extras such as beads or curly ends. None yet.</p>
                : ordering ? <SortableList items={addOns} getId={addOn => addOn.assignmentId} getLabel={addOn => addOn.name} onReorder={reorder} disabled={savingOrder} ariaLabel="Add-on order" className="my-2 divide-y divide-line rounded-md border border-line" itemClassName="flex min-h-12 items-center gap-1 bg-surface px-2 first:rounded-t-md last:rounded-b-md">
                    {(addOn, index) => <>
                        <SortableHandle className="grid h-10 w-7 shrink-0 place-items-center" />
                        <span className="min-w-0 flex-1 truncate font-medium">{addOn.name}</span>
                        <MoveButtons name={addOn.name} first={index === 0} last={index === addOns.length - 1} disabled={savingOrder} onMove={by => move(index, by)} />
                    </>}
                </SortableList>
                : <ul className="my-2 divide-y divide-line overflow-hidden rounded-md border border-line">{addOns.map(addOn => <li key={addOn.assignmentId}>
                    <button type="button" onClick={() => setEditing(addOn)} aria-label={`Edit ${addOn.name}`} className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-subtle">
                        <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2"><span className="font-medium">{addOn.name}</span><span className="tabular-nums text-soft">{priceOf(addOn)}</span>{!addOn.active && <AdminBadge>Hidden</AdminBadge>}</span>
                            {!(addOn.allSizes && addOn.allLengths) && <span className="admin-meta block">{whereText(addOn)}</span>}
                        </span>
                        <ChevronRight className="size-4 text-faint" />
                    </button>
                </li>)}</ul>}
            {addOns && !ordering && !failed && <AdminButton size="sm" onClick={() => setChoosing(true)}><Plus />Add an add-on</AdminButton>}

            {choosing && addOns && <ChooseDialog send={send} used={addOns} onClose={() => setChoosing(false)} onChoose={addOn => { setChoosing(false); if (addOn === "new") setEditing("new"); else setAssigning(addOn); }} />}
            {assigning && <AssignDialog send={send} style={style} items={items} addOn={assigning} onClose={() => setAssigning(null)} onSaved={() => saved(`${assigning.name} added to ${style.name}.`)} />}
            {editing && <AddOnDialog send={send} style={style} items={items} styles={styles} addOn={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={saved} />}
        </section>
    );
}

export function MoveButtons({ name, first, last, disabled, onMove }: { name: string; first: boolean; last: boolean; disabled?: boolean; onMove: (by: number) => void }) {
    return <span className="flex shrink-0">
        <AdminIconButton ghost size="sm" label={`Move ${name} up`} disabled={first || disabled} onClick={() => onMove(-1)}><ChevronUp /></AdminIconButton>
        <AdminIconButton ghost size="sm" label={`Move ${name} down`} disabled={last || disabled} onClick={() => onMove(1)}><ChevronDown /></AdminIconButton>
    </span>;
}

function ChooseDialog({ send, used, onChoose, onClose }: { send: Send; used: BookingAddOn[]; onChoose: (addOn: BookingAddOn | "new") => void; onClose: () => void }) {
    const [library, setLibrary] = useState<BookingAddOn[] | null>(null);
    const [failed, setFailed] = useState("");
    const [query, setQuery] = useState("");
    const load = async () => {
        setFailed("");
        try {
            const all = await send<BookingAddOn[]>("GET", url(), undefined, "Your add-ons could not be loaded.");
            const left = all.filter(addOn => !used.some(other => other.id === addOn.id));
            // With nothing left to choose, go straight to making a new one.
            if (left.length) setLibrary(left); else onChoose("new");
        } catch (cause) { setFailed(errorText(cause, "Your add-ons could not be loaded.")); }
    };
    useEffect(() => { void load(); }, []);
    const found = (library ?? []).filter(addOn => `${addOn.name} ${addOn.description ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
    return (
        <AdminDialog size="sm" title="Add an add-on" description="Choose one you already have, or make a new one." onClose={onClose} bodyClassName="space-y-2">
            {failed ? <AdminLoadError onRetry={() => void load()}>{failed}</AdminLoadError> : !library ? <AdminLoading label="Loading add-ons…" /> : <>
                {library.length > 6 && <AdminSearch label="Search add-ons" value={query} onChange={event => setQuery(event.target.value)} />}
                {found.map(addOn => <button key={addOn.id} type="button" className="admin-choice w-full" onClick={() => onChoose(addOn)}><span className="min-w-0"><span className="block font-medium">{addOn.name}</span>{addOn.description && <span className="block truncate font-normal text-soft">{addOn.description}</span>}</span><span className="shrink-0 font-normal tabular-nums text-soft">{priceOf(addOn)}</span></button>)}
                {!found.length && <p className="py-2 text-soft">No add-ons found. Try a different search.</p>}
            </>}
            {library && <button type="button" className="admin-choice w-full" onClick={() => onChoose("new")}><span className="font-medium">Create a new add-on</span><Plus className="size-4" /></button>}
        </AdminDialog>
    );
}

function AssignDialog({ send, style, items, addOn, onSaved, onClose }: { send: Send; style: Style; items: BookingItem[]; addOn: BookingAddOn; onSaved: () => Promise<void>; onClose: () => void }) {
    const [where, setWhere] = useState(EVERYWHERE);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const save = async () => {
        const problem = whereProblem(where);
        if (problem) return setError(problem);
        setSaving(true); setError("");
        try { await send("POST", url(`/subcategory/${style.id}/${addOn.id}`), pickWhere(where), "The add-on could not be added. Try again."); await onSaved(); }
        catch (cause) { setError(errorText(cause, "The add-on could not be added. Try again.")); setSaving(false); }
    };
    return (
        <AdminDialog size="sm" title={`Add ${addOn.name}`} description={`${priceOf(addOn)}. Choose where customers can pick it.`} busy={saving} onClose={onClose} onSubmit={event => { event.preventDefault(); void save(); }} bodyClassName="space-y-3" footer={<>
            <AdminButton type="button" disabled={saving} onClick={onClose}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving}>Add to this style</AdminButton>
        </>}>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            <WhereFields items={items} value={where} onChange={change => setWhere({ ...where, ...change })} />
        </AdminDialog>
    );
}

function AddOnDialog({ send, style, items, styles, addOn, onSaved, onClose }: { send: Send; style: Style; items: BookingItem[]; styles: Style[]; addOn: BookingAddOn | null; onSaved: (message: string) => Promise<void>; onClose: () => void }) {
    const [form, setForm] = useState<Form>(() => addOn
        ? { ...pickWhere(addOn), name: addOn.name, description: addOn.description ?? "", pricingMode: addOn.pricingMode, price: centsText(addOn.priceCents), raise: addOn.depositBehavior === "ADD_FIXED", deposit: addOn.depositAdjustmentCents ? centsText(addOn.depositAdjustmentCents) : "", styleIds: [style.id] }
        : { ...EVERYWHERE, name: "", description: "", pricingMode: "FIXED", price: "", raise: false, deposit: "", styleIds: [style.id] });
    const [start] = useState(form);
    const [more, setMore] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const change = (next: Partial<Form>) => { setForm(current => ({ ...current, ...next })); setError(""); };
    const fixed = form.pricingMode === "FIXED";
    const many = form.styleIds.length > 1;
    const close = async () => { if (form === start || await confirmDiscard("this add-on")) onClose(); };

    const save = async () => {
        const priceCents = !fixed && !form.price.trim() ? 0 : toCents(form.price);
        const depositCents = form.raise ? toCents(form.deposit) : 0;
        const where = many ? { ...EVERYWHERE, active: form.active } : pickWhere(form);
        if (!form.name.trim()) return setError("Enter a name.");
        if (Number.isNaN(priceCents) || (fixed && priceCents <= 0)) return setError("Enter a price above $0.");
        const problem = !(depositCents >= 0) ? "Enter the extra deposit." : !form.styleIds.length ? "Choose at least one style." : whereProblem(where);
        if (problem) { setMore(true); return setError(problem); }
        setSaving(true); setError("");
        const definition = { ...where, name: form.name.trim(), description: form.description.trim(), pricingMode: form.pricingMode, priceCents, depositBehavior: form.raise ? "ADD_FIXED" : "NO_CHANGE", depositAdjustmentCents: depositCents, subcategoryIds: form.styleIds };
        try {
            if (addOn) {
                await send("PUT", url(`/${addOn.id}`), definition, "The add-on could not be saved. Try again.");
                await send("PUT", url(`/assignments/${addOn.assignmentId}`), where, "The add-on was saved, but where it is offered was not. Try again.");
            } else await send("POST", url(), definition, "The add-on could not be created. Try again.");
            await onSaved(addOn ? "Add-on updated." : "Add-on created.");
        } catch (cause) { setError(errorText(cause, "The add-on could not be saved. Try again.")); setSaving(false); }
    };

    const remove = async () => {
        if (!addOn || !(await confirmAction({ title: `Remove “${addOn.name}”?`, description: `Customers won’t be able to add it to ${style.name}. Other styles keep it.`, confirmLabel: "Remove", danger: true }))) return;
        setSaving(true);
        try { await send("DELETE", url(`/assignments/${addOn.assignmentId}`), undefined, "The add-on could not be removed. Try again."); await onSaved("Add-on removed from this style."); }
        catch (cause) { setError(errorText(cause, "The add-on could not be removed. Try again.")); setSaving(false); }
    };

    return (
        <AdminDialog title={addOn ? "Edit add-on" : "New add-on"} description={addOn ? "A new name or price changes in every style that uses it." : undefined} busy={saving} onClose={() => void close()} onSubmit={event => { event.preventDefault(); void save(); }} bodyClassName="space-y-5" footer={<>
            <AdminButton type="button" disabled={saving} onClick={() => void close()}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving}>{addOn ? "Save changes" : "Create add-on"}</AdminButton>
        </>}>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            <AdminField label="Name" required hint="For example, boho curls."><input autoFocus={!addOn} className="admin-input" value={form.name} onChange={event => change({ name: event.target.value })} /></AdminField>
            <AdminField label={fixed ? "Price in dollars" : "Starting price in dollars"} required={fixed} hint={fixed ? undefined : "It isn’t charged until you confirm the final amount."}><input inputMode="decimal" className="admin-input" value={form.price} onChange={event => change({ price: event.target.value })} /></AdminField>
            <details open={more} onToggle={event => setMore(event.currentTarget.open)} className="border-t border-line">
                <summary className="flex cursor-pointer list-none items-center gap-3 py-3.5 [&::-webkit-details-marker]:hidden"><span className="min-w-0 flex-1"><span className="block font-medium">More options</span><span className="block text-soft">{many ? `${plural(form.styleIds.length, "style")}, all sizes and lengths` : whereText(form)}{form.raise && ", raises the deposit"}{!form.active && ", hidden"}</span></span><ChevronRight className={`size-4 text-faint transition-transform ${more ? "rotate-90" : ""}`} /></summary>
                <div className="space-y-5 pb-1">
                    <AdminField label="Description for customers" optional><textarea rows={2} className="admin-input" value={form.description} onChange={event => change({ description: event.target.value })} /></AdminField>
                    <AdminField label="Price type"><select className="admin-input" value={form.pricingMode} onChange={event => change({ pricingMode: event.target.value as Form["pricingMode"] })}><option value="FIXED">Fixed price</option><option value="STARTING_AT">Starting price</option></select></AdminField>
                    <Check label="Raise the deposit" checked={form.raise} onChange={raise => change({ raise })} />
                    {form.raise && <AdminField label="Extra deposit in dollars" required><input inputMode="decimal" className="admin-input" value={form.deposit} onChange={event => change({ deposit: event.target.value })} /></AdminField>}
                    {!addOn && <fieldset><legend className="admin-label">Styles</legend><Checks options={styles} value={form.styleIds} onChange={styleIds => change({ styleIds })} /></fieldset>}
                    {many ? <><p className="admin-helper">With more than one style, it is offered for all their sizes and lengths.</p><Check label="Show to customers" checked={form.active} onChange={active => change({ active })} /></> : <WhereFields items={items} value={form} onChange={change} />}
                </div>
            </details>
            {addOn && <AdminButton type="button" size="sm" variant="danger" disabled={saving} onClick={() => void remove()}>Remove from this style</AdminButton>}
        </AdminDialog>
    );
}

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) => <label className="flex min-h-9 cursor-pointer items-center gap-2.5"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />{label}</label>;

function Checks({ options, value, onChange }: { options: Style[]; value: number[]; onChange: (ids: number[]) => void }) {
    return <div className="grid max-h-48 gap-x-4 overflow-y-auto rounded-md border border-line px-3 py-1.5 sm:grid-cols-2">{options.map(option => <Check key={option.id} label={option.name} checked={value.includes(option.id)} onChange={checked => onChange(checked ? [...value, option.id] : value.filter(id => id !== option.id))} />)}</div>;
}

function WhereFields({ items, value, onChange }: { items: BookingItem[]; value: Where; onChange: (change: Partial<Where>) => void }) {
    const lengths = items.flatMap(item => (item.lengthOptions ?? []).filter(length => length.id).map(length => ({ id: length.id!, name: `${item.name}, ${length.name}` })));
    return <div>
        <Check label="All sizes" checked={value.allSizes} onChange={allSizes => onChange({ allSizes })} />
        {!value.allSizes && <Checks options={items.map(item => ({ id: item.id!, name: item.name }))} value={value.serviceItemIds} onChange={serviceItemIds => onChange({ serviceItemIds })} />}
        <Check label="All lengths" checked={value.allLengths} onChange={allLengths => onChange({ allLengths })} />
        {!value.allLengths && <Checks options={lengths} value={value.lengthOptionIds} onChange={lengthOptionIds => onChange({ lengthOptionIds })} />}
        <Check label="Show to customers" checked={value.active} onChange={active => onChange({ active })} />
    </div>;
}
