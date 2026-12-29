"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminField, AdminIconButton, AdminPhoto, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { toProxyUrl } from "@/lib/utils/image";
import { uploadFile } from "../../utils";
import { validateFile } from "../../utils/fileValidation";
import { lengthColumns, newKey, newLength, sameName, type SizeDraft, type StyleDraft } from "./model";

const MAX_PHOTOS = 30;

/** Name, lengths and photos of one size. Prices are typed in the table, and all of it is saved with the style. */
export function SizeDialog({ size, draft, token, defaultDepositCents, onDone, onDelete, onClose }: {
    /** Null for a new size. */
    size: SizeDraft | null;
    draft: StyleDraft;
    token: string;
    defaultDepositCents: number;
    onDone: (size: SizeDraft) => void;
    onDelete: () => void;
    onClose: () => void;
}) {
    const [form, setForm] = useState<SizeDraft>(() => {
        if (size) return size;
        const columns = lengthColumns(draft.sizes);
        return { key: newKey(), name: "", description: "", price: "", pricingMode: "BY_LENGTH", sizePhotos: [], lengths: (columns.length ? columns : [""]).map(name => newLength(name, draft, defaultDepositCents)) };
    });
    const [start] = useState(form);
    const [problem, setProblem] = useState<{ field: string; message: string } | null>(null);
    const [uploading, setUploading] = useState(false);
    const [focus, setFocus] = useState("");
    const photos = form.sizePhotos ?? [];
    const byLength = form.pricingMode === "BY_LENGTH";

    const change = (next: Partial<SizeDraft>) => { setForm(current => ({ ...current, ...next })); setProblem(null); };
    const fail = (field: string, message: string) => { setProblem({ field, message }); document.getElementById(field)?.focus(); };
    const close = async () => {
        if (uploading) return;
        if (form !== start && !(await confirmDiscard("your changes to this size"))) return;
        onClose();
    };

    const setPricing = async (mode: SizeDraft["pricingMode"]) => {
        if (mode === "FIXED" && size?.pricingMode === "BY_LENGTH" && size.lengths.length
            && !(await confirmAction({ title: "Switch to one fixed price?", description: "This removes every length price for this size.", confirmLabel: "Switch and remove", danger: true }))) return;
        change({ pricingMode: mode });
    };

    const addLength = () => {
        const length = newLength("", draft, defaultDepositCents);
        setFocus(length.key);
        change({ lengths: [...form.lengths, length] });
    };

    const upload = async (files: FileList) => {
        const chosen = Array.from(files);
        const invalid = chosen.map(validateFile).find(result => !result.valid);
        if (invalid && !invalid.valid) return setProblem({ field: "", message: invalid.error });
        if (photos.length + chosen.length > MAX_PHOTOS) return setProblem({ field: "", message: `Use ${MAX_PHOTOS} photos or fewer for one size.` });
        setUploading(true); setProblem(null);
        try {
            const urls = await Promise.all(chosen.map(file => uploadFile(file, token, {}, true)));
            setForm(current => ({ ...current, sizePhotos: [...current.sizePhotos ?? [], ...urls] }));
        } catch { setProblem({ field: "", message: "Some photos could not be uploaded. Try again." }); }
        finally { setUploading(false); }
    };

    const submit = () => {
        if (uploading) return;
        const name = form.name.trim();
        if (!name) return fail("size-name", "Enter a size name.");
        if (draft.sizes.some(other => other.key !== form.key && sameName(other.name, name))) return fail("size-name", "This style already has that size.");
        if (byLength) {
            if (!form.lengths.length) return fail("size-add-length", "Add at least one length.");
            const empty = form.lengths.find(length => !length.name.trim());
            if (empty) return fail(`name-${empty.key}`, "Every length needs a name.");
            const repeated = form.lengths.find((length, index) => form.lengths.slice(0, index).some(other => sameName(other.name, length.name)));
            if (repeated) return fail(`name-${repeated.key}`, "Each length needs a different name.");
        }
        onDone(form === start && size ? size : { ...form, name, lengths: byLength ? form.lengths.map(length => ({ ...length, name: length.name.trim() })) : [] });
    };

    return (
        <AdminDialog title={size ? `Edit ${size.name}` : "New size"} busy={uploading} onClose={() => void close()} onSubmit={event => { event.preventDefault(); submit(); }} bodyClassName="space-y-5" footer={<>
            <AdminButton type="button" disabled={uploading} onClick={() => void close()}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" disabled={uploading}>{size ? "Done" : "Add size"}</AdminButton>
        </>}>
            {problem && <AdminAlert tone="error">{problem.message}</AdminAlert>}
            <AdminField label="Size name" required hint="For example, small or medium."><input id="size-name" autoFocus={!size} maxLength={120} className="admin-input" aria-invalid={problem?.field === "size-name"} value={form.name} onChange={event => change({ name: event.target.value })} /></AdminField>
            <AdminField label="Pricing"><select className="admin-input" value={form.pricingMode} onChange={event => void setPricing(event.target.value as SizeDraft["pricingMode"])}>
                <option value="BY_LENGTH">A price for each length</option>
                <option value="FIXED">One fixed price, no lengths</option>
            </select></AdminField>

            {byLength && <div>
                <p className="admin-label">Lengths</p>
                <SortableList items={form.lengths} getId={length => length.key} getLabel={length => length.name || "this length"} onReorder={lengths => change({ lengths })} ariaLabel="Length order" className="space-y-2" itemClassName="flex items-center gap-1.5 bg-surface">
                    {(length, index) => <>
                        <SortableHandle className="grid h-10 w-7 shrink-0 place-items-center" />
                        <input id={`name-${length.key}`} autoFocus={length.key === focus} maxLength={100} aria-label={`Length ${index + 1} name`} aria-invalid={problem?.field === `name-${length.key}`} className="admin-input min-w-0 flex-1" value={length.name} onChange={event => change({ lengths: form.lengths.map(other => other.key === length.key ? { ...other, name: event.target.value } : other) })} />
                        <AdminIconButton label={`Remove ${length.name || `length ${index + 1}`}`} ghost danger onClick={() => change({ lengths: form.lengths.filter(other => other.key !== length.key) })}><Trash2 /></AdminIconButton>
                    </>}
                </SortableList>
                <AdminButton id="size-add-length" type="button" size="sm" className="mt-2" onClick={addLength}><Plus />Add length</AdminButton>
                <p className="admin-helper">For this size only. Prices are typed in the table.</p>
            </div>}

            <div>
                <p className="admin-label">Photos <span className="admin-optional">(optional)</span></p>
                <div className="flex flex-wrap gap-2">
                    {photos.map((photo, index) => <AdminPhoto key={`${photo}-${index}`} src={toProxyUrl(photo)} alt={`photo ${index + 1}`} className="size-20" onRemove={() => change({ sizePhotos: photos.filter((_, at) => at !== index) })} />)}
                    <AdminAddPhoto multiple busy={uploading} className="size-20" onFiles={files => void upload(files)} />
                </div>
                <p className="admin-helper">Clients see these when they choose this size. Leave it empty if photos don’t help here.</p>
            </div>
            {size && <AdminButton type="button" size="sm" variant="danger" disabled={uploading} onClick={onDelete}><Trash2 />Delete size</AdminButton>}
        </AdminDialog>
    );
}
