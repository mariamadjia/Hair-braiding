"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminIconButton, AdminLoading, AdminSearch, AdminSegmented, AdminSwitch, RequiredNote, confirmAction } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import type { BookingAddOn, BookingItem, BookingSubcategory, CategoriesData } from "@/lib/booking-types";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";

type Props = { sub: BookingSubcategory; items: BookingItem[]; data: CategoriesData; token: string; onError: (message: string) => void; onSuccess: (message: string) => void };
type Form = { name: string; description: string; pricingMode: "FIXED" | "STARTING_AT"; price: string; depositBehavior: "NO_CHANGE" | "ADD_FIXED"; deposit: string; active: boolean; styleIds: number[]; allSizes: boolean; allLengths: boolean; serviceItemIds: number[]; lengthOptionIds: number[] };

const emptyForm = (subId?: number): Form => ({ name: "", description: "", pricingMode: "FIXED", price: "", depositBehavior: "NO_CHANGE", deposit: "", active: true, styleIds: subId ? [subId] : [], allSizes: true, allLengths: true, serviceItemIds: [], lengthOptionIds: [] });
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export function AddOnsManager({ sub, items, data, token, onError, onSuccess }: Props) {
  const [addOns, setAddOns] = useState<BookingAddOn[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BookingAddOn | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(sub.id));
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [library, setLibrary] = useState<BookingAddOn[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [chosenExisting, setChosenExisting] = useState<BookingAddOn | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({ allSizes: true, allLengths: true, serviceItemIds: [] as number[], lengthOptionIds: [] as number[], active: true });
  const [availableStyles, setAvailableStyles] = useState<BookingSubcategory[]>(sub.id ? [sub] : []);
  const nestedStyles = useMemo(() => data.categories.flatMap(category => category.subcategories ?? []).filter(style => style.id), [data]);
  const allStyles = useMemo(() => {
    const byId = new Map<number, BookingSubcategory>();
    [...availableStyles, ...nestedStyles, sub].forEach(style => { if (style.id) byId.set(style.id, style); });
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [availableStyles, nestedStyles, sub]);
  const lengths = useMemo(() => items.flatMap(item => (item.lengthOptions ?? []).map(length => ({ ...length, size: item.name }))).filter(length => length.id), [items]);
  // While a dialog is open, problems are shown inside it.
  const [dialogError, setDialogError] = useState("");
  const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const load = async () => {
    if (!sub.id) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/add-ons/subcategory/${sub.id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("The add-ons could not be loaded.");
      setAddOns(await response.json());
    } catch (error) { onError(error instanceof Error ? error.message : "The add-ons could not be loaded."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [sub.id, token]);
  useEffect(() => {
    let active = true;
    const loadStyles = async () => {
      try {
        const groups = await Promise.all(data.categories.map(async category => {
          if (category.subcategories?.length) return category.subcategories;
          const response = await fetch(`/api/admin/categories/${category.slug}/subcategories`, {
            headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
          });
          return response.ok ? await response.json() as BookingSubcategory[] : [];
        }));
        if (active) setAvailableStyles(groups.flat());
      } catch {
        if (active && sub.id) setAvailableStyles([sub]);
      }
    };
    void loadStyles();
    return () => { active = false; };
  }, [data.categories, sub, token]);

  const showCreate = () => { setDialogError(""); setEditing(null); setForm(emptyForm(sub.id)); setOpen(true); };
  const showLibrary = async () => {
    setDialogError(""); setLibraryOpen(true); setChosenExisting(null); setLibrarySearch("");
    setAssignmentForm({ allSizes: true, allLengths: true, serviceItemIds: [], lengthOptionIds: [], active: true });
    setLibraryLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/add-ons`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Your add-ons could not be loaded.");
      const result: BookingAddOn[] = await response.json();
      const assignedIds = new Set(addOns.map(item => item.id));
      setLibrary(result.filter(item => !assignedIds.has(item.id)));
    } catch (error) { onError(error instanceof Error ? error.message : "Your add-ons could not be loaded."); setLibraryOpen(false); }
    finally { setLibraryLoading(false); }
  };
  const assignExisting = async () => {
    if (!chosenExisting || !sub.id) return;
    if (!assignmentForm.allSizes && !assignmentForm.serviceItemIds.length) return setDialogError("Choose at least one size.");
    if (!assignmentForm.allLengths && !assignmentForm.lengthOptionIds.length) return setDialogError("Choose at least one length.");
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/add-ons/subcategory/${sub.id}/${chosenExisting.id}`, { method: "POST", headers: authHeaders, body: JSON.stringify(assignmentForm) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "The add-on could not be added. Try again.");
      setLibraryOpen(false); await load(); onSuccess(`${chosenExisting.name} added to ${sub.name}.`);
    } catch (error) { setDialogError(error instanceof Error ? error.message : "The add-on could not be added. Try again."); }
    finally { setSaving(false); }
  };
  const showEdit = (item: BookingAddOn) => {
    setDialogError(""); setEditing(item); setForm({ name: item.name, description: item.description ?? "", pricingMode: item.pricingMode, price: String(item.priceCents / 100), depositBehavior: item.depositBehavior, deposit: String(item.depositAdjustmentCents / 100), active: item.active, styleIds: [item.subcategoryId], allSizes: item.allSizes, allLengths: item.allLengths, serviceItemIds: item.serviceItemIds, lengthOptionIds: item.lengthOptionIds }); setOpen(true);
  };
  const save = async () => {
    if (!form.name.trim() || !sub.id) return setDialogError("Enter a name.");
    const priceCents = Math.round(Number(form.price || 0) * 100);
    if (!Number.isFinite(priceCents) || (form.pricingMode === "FIXED" && priceCents <= 0)) return setDialogError("Enter a price above $0.");
    if (!form.allSizes && !form.serviceItemIds.length) return setDialogError("Choose at least one size.");
    if (!form.allLengths && !form.lengthOptionIds.length) return setDialogError("Choose at least one length.");
    setSaving(true);
    try {
      const sharedAcrossStyles = !editing && form.styleIds.length > 1;
      const definition = { name: form.name.trim(), description: form.description.trim(), pricingMode: form.pricingMode, priceCents, depositBehavior: form.depositBehavior, depositAdjustmentCents: Math.round(Number(form.deposit || 0) * 100), active: form.active, subcategoryIds: form.styleIds, allSizes: sharedAcrossStyles || form.allSizes, allLengths: sharedAcrossStyles || form.allLengths, serviceItemIds: sharedAcrossStyles ? [] : form.serviceItemIds, lengthOptionIds: sharedAcrossStyles ? [] : form.lengthOptionIds };
      if (editing) {
        const response = await fetch(`${API_BASE_URL}/api/admin/add-ons/${editing.id}`, { method: "PUT", headers: authHeaders, body: JSON.stringify(definition) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "The add-on could not be saved. Try again.");
        const assignment = await fetch(`${API_BASE_URL}/api/admin/add-ons/assignments/${editing.assignmentId}`, { method: "PUT", headers: authHeaders, body: JSON.stringify({ active: form.active, allSizes: form.allSizes, allLengths: form.allLengths, serviceItemIds: form.serviceItemIds, lengthOptionIds: form.lengthOptionIds }) });
        if (!assignment.ok) throw new Error("Add-on saved, but its availability could not be updated.");
      } else {
        if (!form.styleIds.length) throw new Error("Choose at least one style.");
        const response = await fetch(`${API_BASE_URL}/api/admin/add-ons`, { method: "POST", headers: authHeaders, body: JSON.stringify(definition) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "The add-on could not be created. Try again.");
      }
      setOpen(false); await load(); onSuccess(editing ? "Add-on updated." : "Add-on created.");
    } catch (error) { setDialogError(error instanceof Error ? error.message : "The add-on could not be saved. Try again."); }
    finally { setSaving(false); }
  };
  const remove = async (item: BookingAddOn) => {
    if (!(await confirmAction({ title: `Remove “${item.name}”?`, description: `Customers won’t be able to add it to ${sub.name}. Other styles keep it.`, confirmLabel: "Remove", danger: true }))) return;
    const response = await fetch(`${API_BASE_URL}/api/admin/add-ons/assignments/${item.assignmentId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return onError("The add-on could not be removed. Try again.");
    setAddOns(current => current.filter(addOn => addOn.assignmentId !== item.assignmentId)); onSuccess("Add-on removed from this style.");
  };
  const reorder = async (next: BookingAddOn[]) => {
    if (!sub.id) return;
    const previous = addOns;
    setAddOns(next);
    const response = await fetch(`${API_BASE_URL}/api/admin/add-ons/subcategory/${sub.id}/reorder`, { method: "POST", headers: authHeaders, body: JSON.stringify(next.map(item => item.assignmentId)) });
    if (!response.ok) { setAddOns(previous); onError("The new order could not be saved, so the old order is back."); }
  };

  const priceOf = (item: BookingAddOn) => `${item.pricingMode === "STARTING_AT" ? "From " : ""}${money(item.priceCents)}`;
  const found = library.filter(item => `${item.name} ${item.description ?? ""}`.toLowerCase().includes(librarySearch.toLowerCase()));

  return <>
    <AdminCard>
      <AdminCardHeader title="Add-ons" description="Extras customers can add after choosing a length." actions={<><AdminButton onClick={() => void showLibrary()}>Use existing</AdminButton><AdminButton onClick={showCreate}><Plus />New add-on</AdminButton></>} />
      {loading ? <AdminLoading label="Loading add-ons…" /> : !addOns.length ? <AdminEmptyState title="No add-ons yet" description="Add an extra such as beads or boho curls." /> : <SortableList items={addOns} getId={item => item.assignmentId} getLabel={item => item.name} onReorder={reorder} ariaLabel="Add-ons order" className="divide-y divide-line" itemClassName="flex items-center gap-2 bg-surface px-2 py-2.5 sm:px-3">{(item) => <>
        <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />
        <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2"><span className="font-medium">{item.name}</span><span className="tabular-nums text-soft">{priceOf(item)}</span>{!item.active && <AdminBadge>Hidden</AdminBadge>}</p><p className="text-soft">{item.allSizes ? "All sizes" : plural(item.serviceItemIds.length, "size")}, {item.allLengths ? "all lengths" : plural(item.lengthOptionIds.length, "length")}</p></div>
        <AdminIconButton ghost label={`Edit ${item.name}`} onClick={() => showEdit(item)}><Pencil /></AdminIconButton>
        <AdminIconButton ghost danger label={`Remove ${item.name}`} onClick={() => void remove(item)}><Trash2 /></AdminIconButton>
      </>}</SortableList>}
    </AdminCard>

    {libraryOpen && <AdminDialog drawer title="Use an existing add-on" description={`Add it to ${sub.name}. Its name and price stay the same.`} busy={saving} onClose={() => setLibraryOpen(false)} bodyClassName="space-y-5" footer={<>
      <AdminButton disabled={saving} onClick={() => setLibraryOpen(false)}>Cancel</AdminButton>
      <AdminButton variant="primary" loading={saving} disabled={!chosenExisting} onClick={() => void assignExisting()}>Add to this style</AdminButton>
    </>}>
      {dialogError && <AdminAlert tone="error">{dialogError}</AdminAlert>}
      {libraryLoading ? <AdminLoading label="Loading add-ons…" /> : !library.length ? <AdminEmptyState title="Nothing left to add" description="This style already has every add-on." /> : <>
        <AdminSearch label="Search add-ons" value={librarySearch} onChange={event => setLibrarySearch(event.target.value)} />
        <div className="space-y-2">{found.map(item => <button key={item.id} type="button" aria-pressed={chosenExisting?.id === item.id} onClick={() => setChosenExisting(item)} className="admin-choice w-full"><span className="min-w-0"><span className="block font-medium">{item.name}</span>{item.description && <span className="block truncate font-normal text-soft">{item.description}</span>}</span><span className="shrink-0 tabular-nums">{priceOf(item)}</span></button>)}{!found.length && <p className="text-soft">No add-ons found. Try a different search.</p>}</div>
      </>}
      {chosenExisting && <><Availability items={items} lengths={lengths} value={assignmentForm} onChange={change => setAssignmentForm({ ...assignmentForm, ...change })} /><Visible checked={assignmentForm.active} onChange={active => setAssignmentForm({ ...assignmentForm, active })} /></>}
    </AdminDialog>}

    {open && <AdminDialog drawer title={editing ? "Edit add-on" : "New add-on"} description="Set the price and where customers can choose it." busy={saving} onClose={() => setOpen(false)} bodyClassName="space-y-5" footer={<>
      <AdminButton disabled={saving} onClick={() => setOpen(false)}>Cancel</AdminButton>
      <AdminButton variant="primary" loading={saving} onClick={() => void save()}>{editing ? "Save changes" : "Create add-on"}</AdminButton>
    </>}>
      {dialogError && <AdminAlert tone="error">{dialogError}</AdminAlert>}
      <AdminField label="Name" required hint="For example, boho curls."><input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} className="admin-input" /></AdminField>
      <AdminField label="Description for customers" optional><textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} rows={3} className="admin-input" /></AdminField>
      <fieldset><legend className="admin-label">Price type</legend><AdminSegmented className="flex" label="Price type" value={form.pricingMode} onChange={pricingMode => setForm({ ...form, pricingMode })} options={[{ value: "FIXED", label: "Fixed price" }, { value: "STARTING_AT", label: "Starting price" }]} /></fieldset>
      <AdminField label={form.pricingMode === "FIXED" ? "Price in dollars" : "Starting price in dollars"} required={form.pricingMode === "FIXED"} optional={form.pricingMode !== "FIXED"} hint={form.pricingMode === "STARTING_AT" ? "Customers see this price, but it isn’t charged until you confirm the final amount." : undefined}><input inputMode="decimal" value={form.price} onChange={event => setForm({ ...form, price: event.target.value.replace(/[^0-9.]/g, "") })} className="admin-input" /></AdminField>
      <fieldset><legend className="admin-label">Deposit</legend><AdminSegmented className="flex" label="Deposit" value={form.depositBehavior} onChange={depositBehavior => setForm({ ...form, depositBehavior, ...(depositBehavior === "NO_CHANGE" ? { deposit: "" } : {}) })} options={[{ value: "NO_CHANGE", label: "No change" }, { value: "ADD_FIXED", label: "Raise the deposit" }]} /></fieldset>
      {form.depositBehavior === "ADD_FIXED" && <AdminField label="Extra deposit in dollars"><input inputMode="decimal" value={form.deposit} onChange={event => setForm({ ...form, deposit: event.target.value.replace(/[^0-9.]/g, "") })} className="admin-input" /></AdminField>}
      {!editing && <fieldset><legend className="admin-label">Styles<span className="admin-required" aria-hidden="true"> *</span></legend><Checks options={allStyles.map(style => ({ id: style.id!, name: style.name, note: style.id === sub.id ? "This style" : undefined }))} value={form.styleIds} onChange={styleIds => setForm({ ...form, styleIds })} />{form.styleIds.length > 1 && <p className="admin-helper">With more than one style, the add-on starts with every size and length. You can change each style later.</p>}</fieldset>}
      <Availability items={items} lengths={lengths} value={form} onChange={change => setForm({ ...form, ...change })} />
      <Visible checked={form.active} onChange={active => setForm({ ...form, active })} />
      <RequiredNote />
    </AdminDialog>}
  </>;
}

type Option = { id: number; name: string; note?: string };
type Where = Pick<Form, "allSizes" | "allLengths" | "serviceItemIds" | "lengthOptionIds">;

function Checks({ options, value, onChange }: { options: Option[]; value: number[]; onChange: (ids: number[]) => void }) {
  return <div className="grid max-h-52 gap-x-4 overflow-y-auto rounded-md border border-line px-3 py-1.5 sm:grid-cols-2">{options.map(option => <label key={option.id} className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={value.includes(option.id)} onChange={event => onChange(event.target.checked ? [...value, option.id] : value.filter(id => id !== option.id))} /><span>{option.name}{option.note && <span className="admin-meta block">{option.note}</span>}</span></label>)}</div>;
}

function Availability({ items, lengths, value, onChange }: { items: BookingItem[]; lengths: { id?: number; name?: string; size: string }[]; value: Where; onChange: (change: Partial<Where>) => void }) {
  return <>
    <fieldset><legend className="admin-label">Sizes</legend><label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={value.allSizes} onChange={event => onChange({ allSizes: event.target.checked, serviceItemIds: event.target.checked ? [] : value.serviceItemIds })} />All sizes</label>{!value.allSizes && <Checks options={items.filter(item => item.id).map(item => ({ id: item.id!, name: item.name }))} value={value.serviceItemIds} onChange={serviceItemIds => onChange({ serviceItemIds })} />}</fieldset>
    <fieldset><legend className="admin-label">Lengths</legend><label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={value.allLengths} onChange={event => onChange({ allLengths: event.target.checked, lengthOptionIds: event.target.checked ? [] : value.lengthOptionIds })} />All lengths</label>{!value.allLengths && <Checks options={lengths.map(length => ({ id: length.id!, name: length.name ?? "Unnamed length", note: length.size }))} value={value.lengthOptionIds} onChange={lengthOptionIds => onChange({ lengthOptionIds })} />}</fieldset>
  </>;
}

const Visible = ({ checked, onChange }: { checked: boolean; onChange: (active: boolean) => void }) => <div className="flex items-center justify-between gap-4 border-t border-line pt-4"><span className="font-medium">Show to customers</span><AdminSwitch label="Show to customers" checked={checked} onChange={onChange} /></div>;
