"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Plus, X } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminIconButton, AdminLoadError, AdminLoading, AdminPhoto, confirmAction, notify } from "@/components/admin/AdminUI";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import type { BookingCategory, GalleryImageItem } from "@/lib/booking-types";
import { formatCents, plural } from "@/lib/admin-format";
import { toProxyUrl } from "@/lib/utils/image";
import { validateFile } from "../../utils/fileValidation";
import { compressImage } from "../../utils/imageCompression";
import { AddOns } from "./AddOns";
import { adminUrl, backendUrl, errorText, saveStyle, STALE, type Send } from "./api";
import { SwitchRow, TextDialog, nameTaken } from "./dialogs";
import { findProblem, hasChanges, insertLength, lengthColumns, newLength, planSave, priceField, rebase, sameName, sharedDeposit, toDraft, type LengthDraft, type SizeDraft, type StyleDetail, type StyleDraft } from "./model";
import { SizeDialog } from "./SizeDialog";

type Open = { kind: "rename" | "note" | "length" | "size" } | { kind: "edit-size"; key: string } | { kind: "photo"; id: number } | null;
const EMPTY: StyleDraft = { sizes: [], deposit: "", depositTouched: false };

/** Everything about one style. Prices, sizes and the deposit wait for Save; photos, order and add-ons save by themselves. */
export function StylePanel({ send, token, category, style, categories, wide, onDetail, onHide, onClose }: {
    send: Send;
    token: string;
    category: BookingCategory;
    style: { id: number; slug: string; name: string };
    categories: BookingCategory[];
    /** Beside the list, instead of over it. */
    wide: boolean;
    onDetail: (detail: StyleDetail) => void;
    onHide: () => Promise<void>;
    /** Asks first when something is not saved. */
    onClose: () => void;
}) {
    const [detail, setDetail] = useState<StyleDetail | null>(null);
    const [original, setOriginal] = useState(EMPTY);
    const [draft, setDraft] = useState(EMPTY);
    const [failed, setFailed] = useState("");
    const [error, setError] = useState<{ message: string; field?: string; stale?: boolean } | null>(null);
    const [busy, setBusy] = useState<"" | "save" | "photo" | "other">("");
    const [open, setOpen] = useState<Open>(null);
    const [focus, setFocus] = useState("");
    const [defaultDeposit, setDefaultDeposit] = useState<number | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const latest = useRef({ original, draft });
    latest.current = { original, draft };

    const loadDetail = () => send<StyleDetail>("GET", adminUrl(`/subcategories/${style.slug}`), undefined, "This style could not be loaded.");
    const show = (fresh: StyleDetail, next: StyleDraft) => { setDetail(fresh); setOriginal(toDraft(fresh.items)); setDraft(next); onDetail(fresh); };
    const start = async () => {
        setFailed(""); setError(null);
        try { const fresh = await loadDetail(); show(fresh, toDraft(fresh.items)); }
        catch (cause) { setFailed(errorText(cause, "This style could not be loaded.")); }
    };
    /** After something saved by itself: brings the page up to date without losing what was typed. */
    const refresh = async () => { const fresh = await loadDetail(); show(fresh, rebase(latest.current.original, latest.current.draft, fresh.items)); return fresh; };

    useEffect(() => {
        void start();
        send("GET", adminUrl("/pricing/deposits")).then(settings => setDefaultDeposit(settings.defaultDepositCents), () => undefined);
        heading.current?.focus();
    }, []);

    const plan = useMemo(() => planSave(original, draft), [original, draft]);
    const dirty = hasChanges(plan);
    // Lets the menu and the list warn before leaving with unsaved changes.
    useEffect(() => {
        document.documentElement.dataset.servicesDirty = String(dirty);
        const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
        window.addEventListener("beforeunload", warn);
        return () => { window.removeEventListener("beforeunload", warn); delete document.documentElement.dataset.servicesDirty; };
    }, [dirty]);

    const change = (next: (current: StyleDraft) => StyleDraft) => { setDraft(next); setError(null); };
    const changeSize = (key: string, next: (size: SizeDraft) => SizeDraft) => change(current => ({ ...current, sizes: current.sizes.map(size => size.key === key ? next(size) : size) }));

    /** Runs one change that saves by itself. */
    const run = async (kind: "photo" | "other", work: () => Promise<void>, fallback: string) => {
        if (busy) return;
        setBusy(kind); setError(null);
        try { await work(); }
        catch (cause) { setError({ message: errorText(cause, fallback) }); }
        finally { setBusy(""); }
    };

    const save = async () => {
        if (busy || !detail) return;
        const problem = findProblem(draft, plan);
        if (problem) { setError(problem); document.getElementById(problem.field)?.focus(); return; }
        if (!dirty) return notify("There is nothing to save.", "info");
        setBusy("save"); setError(null);
        const result = await saveStyle({ send, loadDetail, categorySlug: category.slug, style, original, draft });
        if (result.detail) show(result.detail, result.error ? result.draft : toDraft(result.detail.items));
        else setDraft(result.draft);
        if (result.error) setError({ message: result.error.message, stale: result.error.status === STALE });
        else notify("Style saved.");
        setBusy("");
    };

    const reorderSizes = (sizes: SizeDraft[]) => {
        change(current => ({ ...current, sizes }));
        // A size that is not saved yet has no place on the server, so the order then waits for Save.
        if (sizes.some(size => !size.id)) return;
        void run("other", async () => {
            try { await send("PUT", adminUrl("/services/reorder"), { serviceIds: sizes.map(size => size.id) }, "The new order could not be saved, so the old order is back."); }
            catch (cause) {
                const place = (size: SizeDraft) => original.sizes.findIndex(other => other.id === size.id);
                setDraft(current => ({ ...current, sizes: [...current.sizes].sort((a, b) => place(a) - place(b)) }));
                throw cause;
            }
            await refresh();
            notify("Order saved.");
        }, "The new order could not be saved. Try again.");
    };

    const deleteSize = async (size: SizeDraft) => {
        if (!(await confirmAction({ title: `Delete “${size.name}”?`, description: size.id ? "Its prices and photos are deleted too. This can’t be undone." : "This size is not saved yet.", confirmLabel: "Delete size", danger: true }))) return;
        setOpen(null);
        const without = (current: StyleDraft): StyleDraft => ({ ...current, sizes: current.sizes.filter(other => other.key !== size.key) });
        if (!size.id) return change(without);
        await run("other", async () => {
            await send("DELETE", adminUrl(`/categories/${category.slug}/subcategories/${style.slug}/items/${size.id}`), undefined, "The size could not be deleted. Try again.");
            const before = latest.current;
            const fresh = await loadDetail();
            show(fresh, without(rebase(before.original, before.draft, fresh.items)));
            notify("Size deleted.");
        }, "The size could not be deleted. Try again.");
    };

    const photos = (detail?.galleryImages ?? []) as GalleryImageItem[];
    const addPhoto = (file: File) => {
        const valid = validateFile(file);
        if (!valid.valid) return setError({ message: valid.error });
        void run("photo", async () => {
            const small = await compressImage(file, { maxWidth: 1920, maxHeight: 1920, quality: 0.85, format: "image/webp" });
            const body = new FormData();
            body.append("file", small);
            body.append("categoryId", String(category.id));
            body.append("subcategoryId", String(style.id));
            body.append("title", `${style.name} - ${small.name}`);
            await send("POST", backendUrl("/api/gallery/upload"), body, "The photo could not be uploaded. Try again.");
            await refresh();
            notify("Photo added.");
        }, "The photo could not be uploaded. Try again.");
    };
    const useAsCover = (id: number) => {
        setOpen(null);
        void run("photo", async () => {
            await send("POST", backendUrl("/api/gallery/reorder"), [id, ...photos.map(photo => photo.id).filter(other => other !== id)], "The cover photo could not be changed. Try again.");
            await refresh();
            notify("Cover photo updated.");
        }, "The cover photo could not be changed. Try again.");
    };
    const deletePhoto = async (id: number) => {
        if (!(await confirmAction({ title: "Delete this photo?", description: "It is removed from the gallery and every page of your website. This can’t be undone.", confirmLabel: "Delete photo", danger: true }))) return;
        setOpen(null);
        void run("photo", async () => {
            await send("DELETE", backendUrl(`/api/gallery/${id}`), undefined, "The photo could not be deleted. Try again.");
            await refresh();
            notify("Photo deleted.");
        }, "The photo could not be deleted. Try again.");
    };

    const styleUrl = adminUrl(`/categories/${category.slug}/subcategories/${style.slug}`);
    const saveText = async (body: object, message: string) => {
        await send("PUT", styleUrl, { ...body, subcategoryId: style.id });
        setOpen(null);
        await refresh().catch(() => setError({ message: "It was saved, but the page could not be updated. Reload the page." }));
        notify(message);
    };

    const columns = lengthColumns(draft.sizes);
    const depositCents = defaultDeposit ?? 5000;
    const note = detail?.lengthGuideNoteEnabled ? detail.lengthGuideNote ?? "" : "";
    const name = detail?.name ?? style.name;
    const editing = open?.kind === "edit-size" ? draft.sizes.find(size => size.key === open.key) : undefined;
    const viewing = open?.kind === "photo" ? photos.findIndex(photo => photo.id === open.id) : -1;
    const cover = photos.length === 0 && detail?.image ? detail.image : "";
    const noPhotos = !photos.length && !cover;
    const noSizes = !draft.sizes.length;

    const addLengthTo = (size: SizeDraft, column: string) => {
        const length = newLength(column, draft, depositCents);
        setFocus(length.key);
        changeSize(size.key, current => insertLength(current, length, columns));
    };

    const priceInput = (size: SizeDraft, length?: LengthDraft) => <input
        id={priceField(size, length)}
        aria-label={length ? `${size.name}, ${length.name} price in dollars` : `${size.name}, price in dollars`}
        aria-invalid={error?.field === priceField(size, length)}
        autoFocus={Boolean(length && length.key === focus)}
        inputMode="decimal"
        className="admin-input tabular-nums"
        value={length ? length.price : size.price}
        onChange={event => {
            const price = event.target.value;
            changeSize(size.key, current => length ? { ...current, lengths: current.lengths.map(other => other.key === length.key ? { ...other, price } : other) } : { ...current, price });
        }}
    />;

    const body = failed ? <section><AdminLoadError onRetry={() => void start()}>{failed}</AdminLoadError></section> : !detail ? <AdminLoading label="Loading style…" /> : <>
        {error && <div className="admin-style-message px-4 sm:px-5"><AdminAlert tone="error" onDismiss={() => setError(null)} action={error.stale && <button type="button" className="shrink-0 font-medium underline underline-offset-2" onClick={() => void start()}>Show the latest</button>}>{error.message}</AdminAlert></div>}

        {(noPhotos || noSizes) && <section>
            <h3 className="admin-subtitle">Finish this style</h3>
            <p className="text-soft">{noSizes ? "Customers can’t book it until it has a size." : "A photo helps customers choose."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                {noPhotos && <AdminAddPhoto label="Add a photo" busy={busy === "photo"} disabled={Boolean(busy)} className="h-10 !w-36 !flex-row" onFiles={files => addPhoto(files[0])} />}
                {noSizes && <AdminButton variant="primary" disabled={Boolean(busy)} onClick={() => setOpen({ kind: "size" })}><Plus />Add a size and its prices</AdminButton>}
            </div>
        </section>}

        {!noPhotos && <section>
            <h3 className="admin-subtitle mb-2.5">Photos</h3>
            <div className="flex flex-wrap gap-2.5">
                {photos.map((photo, index) => <button key={photo.id} type="button" disabled={Boolean(busy)} onClick={() => setOpen({ kind: "photo", id: photo.id })} aria-label={`Photo ${index + 1}${index ? "" : ", cover"}`} className="rounded-md hover:opacity-90"><AdminPhoto src={toProxyUrl(photo.imageUrl)} alt="" badge={index ? undefined : "Cover"} className="size-[5.5rem]" /></button>)}
                {cover && <AdminPhoto src={toProxyUrl(cover)} alt={`${name} cover`} badge="Cover" className="size-[5.5rem]" />}
                <AdminAddPhoto busy={busy === "photo"} busyLabel="Saving…" disabled={Boolean(busy)} className="size-[5.5rem]" onFiles={files => addPhoto(files[0])} />
            </div>
        </section>}

        {!noSizes && <section>
            <h3 className="admin-subtitle">Prices in dollars</h3>
            <fieldset disabled={busy === "save"} className="min-w-0">
                <div className="admin-size-table" style={{ "--lengths": Math.max(columns.length, 1) } as CSSProperties}>
                    <div className="admin-size-row admin-size-head" aria-hidden="true"><span>Size</span>{columns.map(column => <span key={column}>{column}</span>)}</div>
                    <SortableList items={draft.sizes} getId={size => size.key} getLabel={size => size.name} onReorder={reorderSizes} disabled={Boolean(busy)} ariaLabel="Size order" itemClassName="admin-size-row relative bg-surface">
                        {size => <>
                            <div className="flex min-w-0 items-center gap-1.5">
                                <SortableHandle className="-ml-1 grid h-10 w-6 shrink-0 place-items-center" />
                                <div className="min-w-0 flex-1">
                                    <span className="block font-medium [overflow-wrap:anywhere]">{size.name}</span>
                                    <button id={`edit-${size.key}`} type="button" className="admin-size-link" onClick={() => setOpen({ kind: "edit-size", key: size.key })} aria-label={`Edit size ${size.name}`}>Edit size</button>
                                </div>
                                {size.sizePhotos?.[0] && <button type="button" onClick={() => setOpen({ kind: "edit-size", key: size.key })} aria-label={`${size.name}: ${plural(size.sizePhotos.length, "photo")} shown to clients`} className="relative mr-1.5 shrink-0">
                                    <img src={toProxyUrl(size.sizePhotos[0])} alt="" className="size-11 rounded-md object-cover" />
                                    {size.sizePhotos.length > 1 && <span className="absolute -right-1.5 -top-1.5 min-w-[1.125rem] rounded-full bg-strong px-1 text-center text-[0.6875rem] leading-[1.125rem] text-surface">{size.sizePhotos.length}</span>}
                                </button>}
                            </div>
                            {size.pricingMode === "FIXED" ? <label className="admin-size-fixed"><span className="text-soft">One price</span>{priceInput(size)}</label>
                                : columns.map(column => {
                                    const length = size.lengths.find(option => sameName(option.name, column));
                                    return <div key={column} data-label={column}>{length ? priceInput(size, length) : <button type="button" className="admin-size-link !min-h-10" onClick={() => addLengthTo(size, column)} aria-label={`Add ${column} to ${size.name}`}>Add</button>}</div>;
                                })}
                        </>}
                    </SortableList>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    <AdminButton type="button" size="sm" onClick={() => setOpen({ kind: "size" })}><Plus />Add size</AdminButton>
                    {draft.sizes.some(size => size.pricingMode === "BY_LENGTH") && <AdminButton type="button" size="sm" onClick={() => setOpen({ kind: "length" })}><Plus />Add length</AdminButton>}
                </div>
            </fieldset>
        </section>}

        {!noSizes && <section>
            <div className="flex items-center justify-between gap-4">
                <label htmlFor="style-deposit"><span className="admin-subtitle block">Deposit in dollars</span><span className="block text-soft">The same for every size.</span></label>
                <input id="style-deposit" inputMode="decimal" disabled={busy === "save"} aria-invalid={error?.field === "style-deposit"} placeholder={defaultDeposit === null ? "" : String(defaultDeposit / 100)} className="admin-input !w-28 shrink-0 tabular-nums" value={draft.deposit} onChange={event => { const deposit = event.target.value; change(current => ({ ...current, deposit, depositTouched: true })); }} />
            </div>
            <p className="admin-helper">{sharedDeposit(original.sizes) === "mixed" && !draft.depositTouched
                ? "The sizes have different deposits now. Type one amount to use it for all of them."
                : `Leave it empty to use the salon default${defaultDeposit === null ? "" : ` (${formatCents(defaultDeposit)})`}. Enter 0 for no deposit.`}</p>
        </section>}

        <AddOns send={send} style={{ id: style.id, name }} items={detail.items} styles={categories.flatMap(entry => entry.subcategories ?? []).flatMap(entry => entry.id ? [{ id: entry.id, name: entry.name }] : []).sort((a, b) => a.name.localeCompare(b.name))} />

        <section className="flex items-center justify-between gap-4">
            <div className="min-w-0"><h3 className="admin-subtitle">Length guide note</h3><p className="text-soft [overflow-wrap:anywhere]">{note || "None"}</p></div>
            <AdminButton size="sm" onClick={() => setOpen({ kind: "note" })} aria-label={`${note ? "Edit" : "Add"} length guide note`}>{note ? "Edit" : "Add"}</AdminButton>
        </section>
        <section><SwitchRow title="On your website" note="Customers can see and book this style." checked disabled={Boolean(busy)} onChange={() => void run("other", onHide, `“${name}” could not be hidden. Try again.`)} /></section>
    </>;

    const footer = detail && !noSizes && <>
        <span role="status" className="admin-meta flex-1 self-center text-right">{dirty && busy !== "save" ? "Not saved" : ""}</span>
        <AdminButton variant="primary" loading={busy === "save"} disabled={Boolean(busy)} onClick={() => void save()}>{busy === "save" ? "Saving…" : "Save changes"}</AdminButton>
    </>;
    const rename = detail && <AdminButton size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => setOpen({ kind: "rename" })}>Rename</AdminButton>;

    return <>
        {wide ? <aside aria-label={name} className="admin-card admin-style-panel">
            <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
                <div className="min-w-0"><h2 ref={heading} tabIndex={-1} className="admin-section-title truncate outline-none">{name}</h2><p className="admin-meta">{category.name}</p></div>
                <div className="flex shrink-0 items-center gap-1">{rename}<AdminIconButton label="Close" ghost size="sm" disabled={busy === "save"} onClick={onClose}><X /></AdminIconButton></div>
            </header>
            <div className="admin-style-sections">{body}</div>
            {footer && <footer className="flex items-center gap-2 border-t border-line px-5 py-3">{footer}</footer>}
        </aside> : <AdminDialog drawer size="lg" title={name} description={category.name} busy={busy === "save"} actions={rename} onClose={onClose} bodyClassName="admin-style-sections" footer={footer || undefined}>{body}</AdminDialog>}

        {(editing || open?.kind === "size") && <SizeDialog size={editing ?? null} draft={draft} token={token} defaultDepositCents={depositCents} onClose={() => setOpen(null)} onDelete={() => editing && void deleteSize(editing)} onDone={size => {
            setOpen(null);
            change(current => ({ ...current, sizes: editing ? current.sizes.map(other => other.key === size.key ? size : other) : [...current.sizes, size] }));
        }} />}
        {open?.kind === "length" && <TextDialog title="Add length" description="To every size that has lengths. To add it to one size, use Edit size." label="Length name" hint="For example, tailbone." saveLabel="Add length" onClose={() => setOpen(null)}
            check={value => !value ? "Enter a length." : columns.some(column => sameName(column, value)) ? "This style already has that length." : ""}
            onSave={value => { setOpen(null); change(current => ({ ...current, sizes: current.sizes.map(size => size.pricingMode === "BY_LENGTH" ? { ...size, lengths: [...size.lengths, newLength(value, current, depositCents)] } : size) })); }} />}
        {open?.kind === "rename" && <TextDialog title="Rename style" label="Name" value={name} saveLabel="Save name" onClose={() => setOpen(null)}
            check={value => !value ? "Enter a name." : nameTaken(categories, value, style.id) ? "A style with this name already exists." : ""}
            onSave={value => saveText({ name: value }, "Name saved.")} />}
        {open?.kind === "note" && <TextDialog title="Length guide note" description="Shown for this style when customers open the length guide." label="Note" hint="Leave empty for no note." maxLength={500} value={detail?.lengthGuideNote ?? ""} saveLabel="Save note" onClose={() => setOpen(null)}
            check={() => ""} onSave={value => saveText({ lengthGuideNoteEnabled: Boolean(value), lengthGuideNote: value }, "Note saved.")} />}
        {viewing >= 0 && <AdminDialog title={viewing ? `Photo ${viewing + 1}` : "Cover photo"} description={viewing ? undefined : "The first photo customers see for this style."} onClose={() => setOpen(null)} footer={<>
            <AdminButton variant="danger" onClick={() => void deletePhoto(photos[viewing].id)}>Delete photo</AdminButton>
            {viewing > 0 ? <AdminButton variant="primary" onClick={() => useAsCover(photos[viewing].id)}>Use as cover</AdminButton> : <AdminButton onClick={() => setOpen(null)}>Close</AdminButton>}
        </>}><img src={toProxyUrl(photos[viewing].imageUrl)} alt={`${name}, photo ${viewing + 1}`} className="max-h-[55dvh] w-full rounded-md bg-fill object-contain" /></AdminDialog>}
    </>;
}
