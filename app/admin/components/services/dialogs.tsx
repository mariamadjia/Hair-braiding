"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminField, AdminLoadError, AdminLoading, AdminPhoto, AdminSwitch, confirmDiscard, notify } from "@/components/admin/AdminUI";
import type { BookingCategory } from "@/lib/booking-types";
import { biggestFirst, type GuideSettings } from "@/lib/guides";
import { galleryApi } from "@/lib/api/gallery";
import { fromProxyUrl, toProxyUrl } from "@/lib/utils/image";
import { MultiImageUploader } from "../MultiImageUploader";
import { validateFile } from "../../utils/fileValidation";
import { compressImage } from "../../utils/imageCompression";
import { adminUrl, backendUrl, errorText, ServicesError, type Send } from "./api";
import { sameName, type StyleDetail } from "./model";

const GuidePreview = dynamic(() => import("./GuidePreview"), { ssr: false });

/** A dialog that saves. onSave throws a ServicesError when something is wrong, and the dialog stays open and says so. */
export function SaveDialog({ title, description, size = "sm", saveLabel, extra, changed, ready = true, onSave, onClose, children }: { title: string; description?: string; size?: "sm" | "md" | "lg"; saveLabel: string; /** A button on the other side of Cancel and Save. */ extra?: ReactNode; changed: boolean; ready?: boolean; onSave: () => Promise<void> | void; onClose: () => void; children: ReactNode }) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const close = async () => { if (!changed || await confirmDiscard()) onClose(); };
    const save = async () => {
        if (saving || !ready) return;
        setSaving(true); setError("");
        try { await onSave(); }
        catch (cause) { setError(errorText(cause, "This could not be saved. Try again.")); setSaving(false); }
    };
    return (
        <AdminDialog size={size} title={title} description={description} busy={saving} onClose={() => void close()} onSubmit={event => { event.preventDefault(); void save(); }} bodyClassName="space-y-5" footer={<>
            {extra}
            <AdminButton type="button" disabled={saving} onClick={() => void close()}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving} disabled={!ready}>{saveLabel}</AdminButton>
        </>}>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            {children}
        </AdminDialog>
    );
}

/** One line of text, such as a new name. */
export function TextDialog({ label, hint, value: initial = "", maxLength = 100, check, onSave, ...dialog }: { title: string; description?: string; label: string; hint?: string; value?: string; maxLength?: number; saveLabel: string; /** Returns what is wrong, if anything. */ check: (value: string) => string; onSave: (value: string) => Promise<void> | void; onClose: () => void }) {
    const [value, setValue] = useState(initial);
    return (
        <SaveDialog {...dialog} changed={value !== initial} onSave={() => {
            const problem = check(value.trim());
            if (problem) throw new ServicesError(problem);
            return onSave(value.trim());
        }}>
            <AdminField label={label} hint={hint}>{maxLength > 200
                ? <textarea autoFocus rows={4} maxLength={maxLength} className="admin-input" value={value} onChange={event => setValue(event.target.value)} />
                : <input autoFocus maxLength={maxLength} className="admin-input" value={value} onChange={event => setValue(event.target.value)} />}</AdminField>
        </SaveDialog>
    );
}

const allStyles = (categories: BookingCategory[]) => categories.flatMap(category => category.subcategories ?? []);
export const nameTaken = (categories: BookingCategory[], name: string, exceptId?: number) => allStyles(categories).some(style => style.id !== exceptId && sameName(style.name, name));

export function AddStyleDialog({ send, categories, onAdded, onClose }: { send: Send; categories: BookingCategory[]; onAdded: (category: BookingCategory, style: StyleDetail) => void; onClose: () => void }) {
    const [slug, setSlug] = useState(categories[0]?.slug ?? "");
    const [name, setName] = useState("");
    const save = async () => {
        const category = categories.find(entry => entry.slug === slug);
        if (!category) throw new ServicesError("Choose a category.");
        if (!name.trim()) throw new ServicesError("Enter a name.");
        if (nameTaken(categories, name)) throw new ServicesError("A style with this name already exists.");
        let created;
        try { created = await send("POST", adminUrl(`/categories/${category.slug}/subcategories`), { name: name.trim(), categoryId: category.id }, "The style could not be added. Try again."); }
        catch (cause) {
            // The server names the web address it would use, which means nothing to the owner.
            if (cause instanceof ServicesError && cause.status === 409 && !/hidden/i.test(cause.message)) throw new ServicesError("A style with this name already exists.");
            throw cause;
        }
        if (!created?.id || !created.slug) throw new ServicesError("The style was added, but could not be opened. Reload the page.");
        onAdded(category, { id: created.id, name: created.name, slug: created.slug, displayOrder: created.displayOrder ?? undefined, items: [], galleryImages: [] });
    };
    return (
        <SaveDialog title="Add style" description="Next you’ll add its photos, sizes and prices." saveLabel="Add style" changed={Boolean(name)} onSave={save} onClose={onClose}>
            <AdminField label="Category"><select className="admin-input" value={slug} onChange={event => setSlug(event.target.value)}>{categories.map(category => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></AdminField>
            <AdminField label="Name" required><input autoFocus maxLength={100} className="admin-input" value={name} onChange={event => setName(event.target.value)} /></AdminField>
        </SaveDialog>
    );
}

export function CategoryDialog({ send, token, category, categories, onSaved, onHide, onClose }: { send: Send; token: string; category: BookingCategory; categories: BookingCategory[]; onSaved: (name: string) => void; onHide: () => void; onClose: () => void }) {
    const [name, setName] = useState(category.name);
    const [images, setImages] = useState<string[] | null>(null);
    const [savedImages, setSavedImages] = useState<string[]>([]);
    const [failed, setFailed] = useState("");
    const load = async () => {
        setFailed("");
        try {
            const detail = await send("GET", adminUrl(`/categories/${category.slug}`), undefined, "This category could not be loaded.");
            const urls: string[] = detail.flippingImages?.length ? detail.flippingImages : (detail.galleryImages ?? []).map((image: { imageUrl?: string }) => image.imageUrl).filter(Boolean);
            setImages(urls.map(toProxyUrl)); setSavedImages(urls.map(toProxyUrl));
        } catch (cause) { setFailed(errorText(cause, "This category could not be loaded.")); }
    };
    useEffect(() => { void load(); }, [category.slug]);
    const count = images?.length ?? 0;
    const photosChanged = JSON.stringify(images ?? []) !== JSON.stringify(savedImages);

    const save = async () => {
        const next = name.trim();
        if (next.length < 2) throw new ServicesError("Use at least 2 characters for the name.");
        if (categories.some(other => other.id !== category.id && sameName(other.name, next))) throw new ServicesError("A category with this name already exists.");
        if (count < 3) throw new ServicesError("Add at least 3 photos.");
        if (count > 5) throw new ServicesError("Use 5 photos or fewer.");
        // Only the name is sent, so the description on the public Services page stays as it is.
        if (next !== category.name) await send("PUT", adminUrl(`/categories/${category.slug}`), { name: next }, "The category could not be saved. Try again.");
        if (photosChanged) {
            try { await galleryApi.updateCategoryFlippingImages(category.id!, images!.map(fromProxyUrl).filter(Boolean)); }
            catch { throw new ServicesError("The photos could not be saved. Try again."); }
        }
        onSaved(next);
    };

    return (
        <SaveDialog size="md" title="Edit category" saveLabel="Save category" ready={images !== null} changed={name !== category.name || photosChanged} onSave={save} onClose={onClose}>
            <AdminField label="Name" required><input maxLength={100} className="admin-input" value={name} onChange={event => setName(event.target.value)} /></AdminField>
            <div>
                <p className="admin-label">Photos<span className="admin-required" aria-hidden="true"> *</span></p>
                {failed ? <AdminLoadError onRetry={() => void load()}>{failed}</AdminLoadError> : !images ? <AdminLoading label="Loading photos…" className="!py-8" /> : <>
                    <MultiImageUploader images={images} token={token} categoryId={category.id} onChange={setImages} />
                    <p role="status" className="admin-helper">{count < 3 ? `Add ${3 - count} more. A category needs 3 to 5 photos.` : `${count} of 5 photos. Customers see these in the gallery.`}</p>
                </>}
            </div>
            <AdminButton type="button" size="sm" onClick={onHide}><EyeOff />Hide category from website</AdminButton>
        </SaveDialog>
    );
}

/** The two guides customers can open while booking. Every style shares them. */
export function GuidesDialog({ send, onClose }: { send: Send; onClose: () => void }) {
    const [guides, setGuides] = useState<GuideSettings | null>(null);
    const [saved, setSaved] = useState<GuideSettings | null>(null);
    const [failed, setFailed] = useState("");
    const [uploading, setUploading] = useState("");
    const [photoError, setPhotoError] = useState("");
    const [previewing, setPreviewing] = useState(false);
    const url = backendUrl("/api/admin/guides");
    const load = async () => {
        setFailed("");
        try { const settings = await send<GuideSettings>("GET", url, undefined, "The guides could not be loaded."); setGuides(settings); setSaved(settings); }
        catch (cause) { setFailed(errorText(cause, "The guides could not be loaded.")); }
    };
    useEffect(() => { void load(); }, []);

    const setPhoto = (key: string, imageUrl: string | null) => setGuides(current => current && { ...current, sizes: current.sizes.map(size => size.guideKey === key ? { ...size, imageUrl } : size) });
    const upload = async (file: File, key: string) => {
        const valid = validateFile(file);
        if (!valid.valid) return setPhotoError(valid.error);
        setUploading(key); setPhotoError("");
        try {
            const body = new FormData();
            body.append("file", await compressImage(file, { maxWidth: 1800, maxHeight: 1800, quality: 0.88, format: "image/webp" }));
            body.append("title", `${key} size guide`);
            const { imageUrl } = await send("POST", backendUrl("/api/gallery/upload"), body, "The picture could not be uploaded. Try again.");
            setPhoto(key, imageUrl);
        } catch (cause) { setPhotoError(errorText(cause, "The picture could not be uploaded. Try again.")); }
        finally { setUploading(""); }
    };

    const save = async () => {
        const result = await send<GuideSettings>("PUT", url, guides, "The guides could not be saved. Try again.");
        setSaved(result);
        if (guides!.lengthGuideEnabled && !result.lengthGuideEnabled) { setGuides(result); throw new ServicesError("Your other changes were saved, but the length guide could not be turned on."); }
        notify("Guides saved.");
        onClose();
    };
    const sizes = biggestFirst(guides?.sizes ?? []);
    const ready = sizes.flatMap(size => size.imageUrl ? [{ guideKey: size.guideKey, name: size.displayName, imageUrl: size.imageUrl }] : []);
    const missing = sizes.filter(size => !size.imageUrl).map(size => size.displayName);
    const them = missing.length > 1 ? "them" : "it";

    return <>
        <SaveDialog size="lg" title="Guides" description="Shared by every style." saveLabel="Save guides" ready={guides !== null && !uploading} changed={guides !== saved} onSave={save} onClose={onClose}
            extra={guides && <AdminButton type="button" className="sm:mr-auto" disabled={!guides.sizeGuideEnabled || ready.length < 2 || Boolean(uploading)} onClick={() => setPreviewing(true)}>See what customers see</AdminButton>}>
            {failed ? <AdminLoadError onRetry={() => void load()}>{failed}</AdminLoadError> : !guides ? <AdminLoading label="Loading guides…" /> : <>
                <section className="space-y-4">
                    <SwitchRow title="Size guide" note="Customers see these pictures when they tap Compare sizes." checked={guides.sizeGuideEnabled} onChange={sizeGuideEnabled => setGuides({ ...guides, sizeGuideEnabled })} />
                    {photoError && <AdminAlert tone="error">{photoError}</AdminAlert>}
                    <div className={`grid grid-cols-3 gap-3 sm:grid-cols-6 ${guides.sizeGuideEnabled ? "" : "opacity-50"}`}>{sizes.map(size => <div key={size.guideKey} className="min-w-0">
                        {size.imageUrl && uploading !== size.guideKey ? <AdminPhoto src={toProxyUrl(size.imageUrl)} alt={`${size.displayName} guide picture`} className="aspect-[4/5] h-auto w-full" />
                            : <AdminAddPhoto label="Add picture" busy={uploading === size.guideKey} disabled={Boolean(uploading)} onFiles={files => void upload(files[0], size.guideKey)} className="aspect-[4/5] h-auto w-full" />}
                        <p className="admin-subtitle mt-2">{size.displayName}</p>
                        {size.imageUrl && uploading !== size.guideKey && <div className="flex flex-wrap gap-x-3">
                            <label className={`admin-text-action ${uploading ? "pointer-events-none opacity-60" : ""}`}>Replace<span className="sr-only"> the {size.displayName} picture</span><input type="file" accept="image/*" disabled={Boolean(uploading)} className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file, size.guideKey); event.target.value = ""; }} /></label>
                            <button type="button" className="admin-text-action" disabled={Boolean(uploading)} onClick={() => setPhoto(size.guideKey, null)}>Remove<span className="sr-only"> the {size.displayName} picture</span></button>
                        </div>}
                    </div>)}</div>
                    {!guides.sizeGuideEnabled ? <AdminAlert tone="warning">The size guide is off, so customers won’t see Compare sizes.</AdminAlert>
                        : ready.length < 2 ? <AdminAlert tone="warning">Customers need at least 2 pictures to compare. Add more to show Compare sizes.</AdminAlert>
                        : missing.length > 0 && <AdminAlert tone="warning">{new Intl.ListFormat("en").format(missing)} {missing.length > 1 ? "have" : "has"} no picture, so customers won’t see {them} in Compare sizes. They can still book {them}.</AdminAlert>}
                </section>
                <div className="border-t border-line pt-5">
                    <SwitchRow title="Length guide" note="A drawing that changes as customers tap a length. You don’t need to add anything." checked={guides.lengthGuideEnabled} onChange={lengthGuideEnabled => setGuides({ ...guides, lengthGuideEnabled })} />
                </div>
            </>}
        </SaveDialog>
        {previewing && <GuidePreview sizes={ready} saved={guides === saved} onClose={() => setPreviewing(false)} />}
    </>;
}

export const SwitchRow = ({ title, note, checked, disabled, onChange }: { title: string; note: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) => <div className="flex items-center justify-between gap-4"><div><p className="admin-subtitle">{title}</p><p className="text-soft">{note}</p></div><AdminSwitch label={title} checked={checked} disabled={disabled} onChange={onChange} /></div>;
