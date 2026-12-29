"use client";

import { useEffect, useState } from "react";
import type { BookingItem } from "@/lib/booking-types";
import { LengthOptionsEditor } from "./LengthOptionsEditor";
import { toProxyUrl } from "@/lib/utils/image";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminField, AdminPhoto, AdminSegmented, AdminSums, AdminSwitch, RequiredNote, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { formatCents, formatMoney } from "@/lib/admin-format";
import { uploadFile } from "../utils";

export function ItemForm({ initial, token, onSave, onCancel }: { initial: BookingItem; token: string; categoryId?: number; subcategoryId?: number; onSave: (item: BookingItem) => Promise<void>; onCancel: () => void }) {
    const [item, setItem] = useState<BookingItem>(() => ({
        ...initial,
        pricingMode: initial.pricingMode ?? "BY_LENGTH",
    }));
    const [error, setError] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [pricingTab, setPricingTab] = useState<"REGULAR" | "KNOTLESS">("REGULAR");
    const [defaultDepositCents, setDefaultDepositCents] = useState(5000);
    const [customDeposit, setCustomDeposit] = useState(initial.depositOverrideCents != null);
    const [depositInput, setDepositInput] = useState(initial.depositOverrideCents == null ? "" : (initial.depositOverrideCents / 100).toFixed(2));
    const photos = item.sizePhotos ?? [];

    useEffect(() => {
        fetch("/api/admin/pricing/deposits", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
            .then(response => response.ok ? response.json() : null)
            .then(payload => { if (typeof payload?.defaultDepositCents === "number") setDefaultDepositCents(payload.defaultDepositCents); })
            .catch(() => undefined);
    }, [token]);

    useEffect(() => {
        const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
        window.addEventListener("beforeunload", beforeUnload);
        return () => window.removeEventListener("beforeunload", beforeUnload);
    }, [dirty]);

    useEffect(() => {
        const keyboardSave = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && dirty && !saving) { event.preventDefault(); void handleSave(); }
        };
        window.addEventListener("keydown", keyboardSave);
        return () => window.removeEventListener("keydown", keyboardSave);
    }, [item, dirty, saving]);

    const set = (field: keyof BookingItem, value: unknown) => { setItem(previous => ({ ...previous, [field]: value })); setDirty(true); setError(null); };
    const setKnotlessMode = (mode: "ADJUSTMENT" | "SEPARATE") => {
        setItem(previous => {
            const adjustment = Number((previous.knotlessPriceAdjustment || "0").replace(/[^0-9.]/g, "")) || 0;
            return {
                ...previous,
                knotlessPricingMode: mode,
                lengthOptions: mode === "SEPARATE"
                    ? (previous.lengthOptions ?? []).map(option => ({
                        ...option,
                        knotlessPrice: option.knotlessPrice?.replace(/^\$+/, "")
                            || String((Number((option.price || "0").replace(/[^0-9.]/g, "")) || 0) + adjustment),
                    }))
                    : previous.lengthOptions,
            };
        });
        setDirty(true);
        setError(null);
    };

    const setPricingMode = async (mode: "FIXED" | "BY_LENGTH") => {
        if (mode === item.pricingMode) return;
        if (mode === "FIXED" && item.lengthOptions?.length
            && !(await confirmAction({ title: "Switch to one fixed price?", description: "This removes every length price for this size.", confirmLabel: "Switch and remove", danger: true }))) return;
        setItem(previous => ({
            ...previous,
            pricingMode: mode,
            lengthOptions: mode === "FIXED" ? [] : previous.lengthOptions,
            knotlessPricingMode: mode === "FIXED" ? "ADJUSTMENT" : previous.knotlessPricingMode,
        }));
        setDirty(true);
        setError(null);
    };

    const handleSave = async () => {
        if (!item.name.trim() || saving || uploading) return;
        if (item.pricingMode === "FIXED" && !item.price?.trim()) {
            setError("Enter a price.");
            return;
        }
        if (item.pricingMode === "BY_LENGTH" && !item.lengthOptions?.length) {
            setError("Add at least one length and its price.");
            return;
        }
        if (customDeposit && (item.depositOverrideCents == null || item.depositOverrideCents < 0)) {
            setError("Enter a deposit amount.");
            return;
        }
        setSaving(true); setError(null);
        try {
            await onSave({ ...item, sizePhotos: photos });
            setDirty(false);
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "This size could not be saved. Try again.");
        } finally { setSaving(false); }
    };

    const handleCancel = async () => {
        if (dirty && !(await confirmDiscard("your changes to this size"))) return;
        onCancel();
    };

    const uploadPhotos = async (files: FileList) => {
        setUploading(true); setError(null);
        try {
            const urls = await Promise.all(Array.from(files).map(file => uploadFile(file, token, {}, true)));
            set("sizePhotos", [...photos, ...urls]);
        } catch { setError("Some photos could not be uploaded. Try again."); }
        finally { setUploading(false); }
    };

    const separate = item.knotlessPricingMode === "SEPARATE";
    const deposit = Number(item.depositOverrideCents ?? defaultDepositCents);
    const amount = (value?: string) => Number((value || "0").replace(/[^0-9.]/g, "")) || 0;
    const adjustmentField = <AdminField label="Extra for knotless, in dollars" hint="Added to every regular price." className="max-w-xs"><input inputMode="decimal" className="admin-input" value={(item.knotlessPriceAdjustment ?? "0").replace("$", "")} onChange={event => set("knotlessPriceAdjustment", event.target.value.replace(/[^0-9.]/g, ""))} /></AdminField>;
    const section = "space-y-4 border-t border-line pt-5";

    return (
        <AdminDialog size="lg" title={initial.id == null ? "New size" : `Edit ${initial.name}`} description="Name, prices, deposit and photos." busy={saving} onClose={() => void handleCancel()} onSubmit={event => { event.preventDefault(); void handleSave(); }} bodyClassName="space-y-5" footer={<>
            <AdminButton type="button" disabled={saving} onClick={() => void handleCancel()}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving} disabled={!dirty || !item.name.trim() || uploading}>{initial.id == null ? "Add size" : "Save changes"}</AdminButton>
        </>}>
            {error && <AdminAlert tone="error" onDismiss={() => setError(null)}>{error}</AdminAlert>}
            <AdminField label="Size name" required hint="For example, small or medium." className="max-w-sm"><input className="admin-input" value={item.name} onChange={event => set("name", event.target.value)} /></AdminField>

            <section className={section}>
                <h3 className="admin-section-title">Prices</h3>
                <fieldset className="grid gap-2 sm:grid-cols-2">
                    <legend className="sr-only">How this size is priced</legend>
                    <button type="button" aria-pressed={item.pricingMode === "BY_LENGTH"} onClick={() => void setPricingMode("BY_LENGTH")} className="admin-choice"><span><span className="block font-medium">Price by length</span><span className="block font-normal text-soft">Customers choose a length.</span></span></button>
                    <button type="button" aria-pressed={item.pricingMode === "FIXED"} onClick={() => void setPricingMode("FIXED")} className="admin-choice"><span><span className="block font-medium">One fixed price</span><span className="block font-normal text-soft">Customers don’t choose a length.</span></span></button>
                </fieldset>
                <div className="flex items-center justify-between gap-4"><div><p className="font-medium">Offer regular and knotless</p><p className="text-soft">Customers choose one when they book.</p></div><AdminSwitch label="Offer regular and knotless" checked={Boolean(item.foundationChoicesEnabled)} onChange={value => set("foundationChoicesEnabled", value)} /></div>

                {item.pricingMode === "FIXED" ? <>
                    <AdminField label="Price in dollars" required className="max-w-xs"><input inputMode="decimal" className="admin-input" value={(item.price ?? "").replace("$", "")} onChange={event => set("price", event.target.value.replace(/[^0-9.]/g, ""))} /></AdminField>
                    {item.foundationChoicesEnabled && adjustmentField}
                </> : <>
                    {item.foundationChoicesEnabled && <AdminSegmented className="flex" label="Prices to edit" value={pricingTab} onChange={setPricingTab} options={[{ value: "REGULAR", label: "Regular" }, { value: "KNOTLESS", label: "Knotless" }]} />}
                    {!item.foundationChoicesEnabled || pricingTab === "REGULAR" ? <LengthOptionsEditor options={item.lengthOptions ?? []} onChange={options => set("lengthOptions", options)} /> : <>
                        <fieldset className="grid gap-2 sm:grid-cols-2">
                            <legend className="sr-only">How knotless is priced</legend>
                            <button type="button" aria-pressed={!separate} onClick={() => setKnotlessMode("ADJUSTMENT")} className="admin-choice"><span><span className="block font-medium">Regular price plus an extra</span><span className="block font-normal text-soft">The same extra for every length.</span></span></button>
                            <button type="button" aria-pressed={separate} onClick={() => setKnotlessMode("SEPARATE")} className="admin-choice"><span><span className="block font-medium">Its own prices</span><span className="block font-normal text-soft">Set each length yourself.</span></span></button>
                        </fieldset>
                        {separate ? <LengthOptionsEditor options={item.lengthOptions ?? []} onChange={options => set("lengthOptions", options)} priceField="knotlessPrice" title="Knotless prices" editStructure={false} /> : <>
                            {adjustmentField}
                            {(item.lengthOptions ?? []).length > 0 && <div className="rounded-md bg-subtle p-4"><p className="admin-meta mb-2">Knotless prices customers will see</p><AdminSums rows={(item.lengthOptions ?? []).map(option => [option.name || "Length", formatMoney(amount(option.price) + amount(item.knotlessPriceAdjustment))])} /></div>}
                        </>}
                    </>}
                </>}
            </section>

            <section className={section}>
                <h3 className="admin-section-title">Deposit</h3>
                <fieldset className="grid gap-2 sm:grid-cols-2">
                    <legend className="sr-only">Deposit for this size</legend>
                    <button type="button" aria-pressed={!customDeposit} onClick={() => { setCustomDeposit(false); set("depositOverrideCents", null); }} className="admin-choice"><span><span className="block font-medium">Salon default, {formatCents(defaultDepositCents)}</span><span className="block font-normal text-soft">Changes when the default changes.</span></span></button>
                    <button type="button" aria-pressed={customDeposit} onClick={() => { const cents = item.depositOverrideCents ?? defaultDepositCents; setCustomDeposit(true); setDepositInput((cents / 100).toFixed(2)); set("depositOverrideCents", cents); }} className="admin-choice"><span><span className="block font-medium">Another amount</span><span className="block font-normal text-soft">Only for this size.</span></span></button>
                </fieldset>
                {customDeposit && <AdminField label="Deposit in dollars" required className="max-w-xs"><input inputMode="decimal" className="admin-input" value={depositInput} onChange={event => { const clean = event.target.value.replace(/[^0-9.]/g, ""); setDepositInput(clean); set("depositOverrideCents", clean && Number.isFinite(Number(clean)) ? Math.round(Number(clean) * 100) : null); }} /></AdminField>}
                <p className="text-soft">{deposit === 0 ? "Customers won’t be asked for a deposit or a card." : `Customers pay a ${formatCents(deposit)} deposit to request this size.`}</p>
            </section>

            <section className={section}>
                <h3 className="admin-section-title">Photos <span className="admin-optional">(optional)</span></h3>
                <div className="flex flex-wrap gap-2">
                    {photos.map((photo, index) => <AdminPhoto key={`${photo}-${index}`} src={toProxyUrl(photo)} alt={`size photo ${index + 1}`} onRemove={() => set("sizePhotos", photos.filter((_, photoIndex) => photoIndex !== index))} />)}
                    <AdminAddPhoto multiple busy={uploading} disabled={saving} onFiles={files => void uploadPhotos(files)} />
                </div>
            </section>
            <RequiredNote />
        </AdminDialog>
    );
}
