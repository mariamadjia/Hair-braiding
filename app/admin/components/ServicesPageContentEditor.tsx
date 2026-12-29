"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Image as ImageIcon } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminField, AdminListDetail, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminSaveBar, confirmDiscard, notify } from "@/components/admin/AdminUI";
import type { BookingCategory, CategorySummary } from "@/lib/booking-types";
import { toProxyUrl } from "@/lib/utils/image";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";

const WORD_LIMIT = 100;

const countWords = (value: string) => value.trim() ? value.trim().split(/\s+/).length : 0;
const limitWords = (value: string) => {
    const words = value.match(/\S+\s*/g);
    return words && words.length > WORD_LIMIT ? words.slice(0, WORD_LIMIT).join("").trimEnd() : value;
};

const coverFor = (category?: BookingCategory | null) => {
    const source = category?.flippingImages?.[0] || category?.image;
    return source ? toProxyUrl(source) : "";
};

export function ServicesPageContentEditor({ categorySummaries, token, onEditCategory, onCategoriesRefresh, loading: loadingList, loadError }: {
    categorySummaries: CategorySummary[];
    token: string;
    onEditCategory: (slug: string) => void;
    onCategoriesRefresh?: () => Promise<unknown>;
    loading?: boolean;
    /** Why the list of categories could not be loaded. */
    loadError?: string;
}) {
    const ordered = useMemo(() => [...categorySummaries].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)), [categorySummaries]);
    const [categories, setCategories] = useState(ordered);
    const [selectedSlug, setSelectedSlug] = useState(ordered[0]?.slug ?? "");
    const [details, setDetails] = useState<Record<string, BookingCategory>>({});
    const [tagline, setTagline] = useState("");
    const [description, setDescription] = useState("");
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        setCategories(ordered);
        if (!selectedSlug && ordered[0]?.slug) setSelectedSlug(ordered[0].slug);
    }, [ordered, selectedSlug]);

    useEffect(() => {
        const missing = ordered.filter(category => !details[category.slug]);
        if (!missing.length) return;
        let active = true;
        Promise.all(missing.map(async category => {
            const response = await fetch(`/api/admin/categories/${category.slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
            if (!response.ok) return null;
            return response.json() as Promise<BookingCategory>;
        })).then(results => {
            if (!active) return;
            setDetails(current => results.reduce((next, category) => category ? { ...next, [category.slug]: category } : next, current));
        }).catch(() => undefined);
        return () => { active = false; };
    }, [ordered, token]);

    useEffect(() => {
        if (!selectedSlug) return;
        const cached = details[selectedSlug];
        if (cached) {
            setTagline(cached.serviceTagline ?? "");
            setDescription(cached.serviceDescription ?? "");
            setDirty(false);
            return;
        }

        let active = true;
        setLoading(true);
        fetch(`/api/admin/categories/${selectedSlug}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
        })
            .then(async response => {
                if (!response.ok) throw new Error("This category could not be loaded. Try again.");
                return response.json();
            })
            .then((category: BookingCategory) => {
                if (!active) return;
                setDetails(current => ({ ...current, [selectedSlug]: category }));
                setTagline(category.serviceTagline ?? "");
                setDescription(category.serviceDescription ?? "");
                setDirty(false);
            })
            .catch(cause => active && setError(cause instanceof Error ? cause.message : "This category could not be loaded. Try again."))
            .finally(() => active && setLoading(false));
        return () => { active = false; };
    }, [selectedSlug, token]);

    // Lets the menu warn before leaving with unsaved changes.
    useEffect(() => {
        document.documentElement.dataset.servicesContentDirty = String(dirty);
        return () => { delete document.documentElement.dataset.servicesContentDirty; };
    }, [dirty]);

    const selectCategory = async (slug: string) => {
        if (slug === selectedSlug) return;
        if (dirty && !(await confirmDiscard("your changes to this category"))) return;
        setSelectedSlug(slug);
        setError("");
    };

    const save = async () => {
        const selected = details[selectedSlug];
        if (!selected || saving) return;
        setSaving(true);
        setError("");
        try {
            const response = await fetch(`/api/admin/categories/${selectedSlug}`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({ name: selected.name, serviceTagline: tagline, serviceDescription: description }),
            });
            if (!response.ok) throw new Error("The text could not be saved. Try again.");
            setDetails(current => ({ ...current, [selectedSlug]: { ...selected, serviceTagline: tagline, serviceDescription: description } }));
            setDirty(false);
            notify("Services page saved.");
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "The text could not be saved. Try again.");
        } finally {
            setSaving(false);
        }
    };

    const cancel = () => {
        const selected = details[selectedSlug];
        setTagline(selected?.serviceTagline ?? "");
        setDescription(selected?.serviceDescription ?? "");
        setDirty(false);
        setError("");
    };

    const reorderCategories = async (next: CategorySummary[]) => {
        const previous = categories;
        setCategories(next.map((category, displayOrder) => ({ ...category, displayOrder })));
        setError("");
        try {
            const ids = next.map(category => category.id).filter((id): id is number => typeof id === "number");
            if (ids.length !== next.length) throw new Error("The new order could not be saved. Refresh the page and try again.");
            const response = await fetch("/api/admin/categories/reorder", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify(ids),
            });
            if (!response.ok) throw new Error("The new order could not be saved. Try again.");
            await onCategoriesRefresh?.();
            notify("Order saved.");
        } catch (cause) {
            setCategories(previous);
            setError(cause instanceof Error ? cause.message : "The new order could not be saved. Try again.");
        }
    };

    const selectedSummary = ordered.find(category => category.slug === selectedSlug);
    const selected = details[selectedSlug] ?? (selectedSummary ? { ...selectedSummary } as BookingCategory : null);
    const cover = coverFor(selected);

    const list = <SortableList items={categories} getId={category => category.id ?? category.slug} getLabel={category => category.name} onReorder={next => void reorderCategories(next)} ariaLabel="Services page category order" itemClassName="relative flex items-center border-b border-line bg-surface pl-2">
        {category => {
            const detail = details[category.slug];
            const image = coverFor(detail);
            const complete = Boolean(detail?.serviceTagline?.trim() && detail?.serviceDescription?.trim());
            return <>
                <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />
                <button type="button" aria-current={selectedSlug === category.slug} onClick={() => void selectCategory(category.slug)} className="admin-list-item !flex min-w-0 flex-1 items-center gap-3 !border-b-0 !pl-2">
                    {image ? <img src={image} alt="" className="size-10 shrink-0 rounded-md object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-md bg-fill"><ImageIcon className="size-4 text-faint" /></span>}
                    <span className="min-w-0"><span className="block truncate font-medium">{category.name}</span>{detail && !complete && <AdminBadge tone="warning">Text missing</AdminBadge>}</span>
                </button>
            </>;
        }}
    </SortableList>;

    return (
        <AdminPage>
            <AdminPageHeader title="Services page" description="The text and order of categories on your public Services page." actions={<a href="/services" target="_blank" rel="noreferrer" className="admin-button admin-button-secondary"><ExternalLink />View page</a>} />
            {error && !dirty && <AdminAlert tone="error" onDismiss={() => setError("")}>{error}</AdminAlert>}
            {!categories.length ? loadError ? <AdminLoadError onRetry={() => void onCategoriesRefresh?.()}>{loadError}</AdminLoadError> : loadingList ? <AdminLoading label="Loading categories…" /> : <AdminCard><AdminEmptyState title="No categories yet" description="Add a category in Services first." /></AdminCard> : <AdminCard className="overflow-hidden">
                <AdminListDetail list={list} backLabel="All categories">
                    {loading ? <AdminLoading label="Loading category…" /> : selected && <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="admin-section-title">{selected.name}</h2>
                            <AdminButton size="sm" onClick={() => onEditCategory(selectedSlug)}>Change name or photo</AdminButton>
                        </div>
                        <AdminField label="Tagline" hint={`${countWords(tagline)} of ${WORD_LIMIT} words`}><input className="admin-input" value={tagline} onChange={event => { setTagline(limitWords(event.target.value)); setDirty(true); setError(""); }} /></AdminField>
                        <AdminField label="Description" hint={`${countWords(description)} of ${WORD_LIMIT} words`}><textarea rows={4} className="admin-input" value={description} onChange={event => { setDescription(limitWords(event.target.value)); setDirty(true); setError(""); }} /></AdminField>
                        <div>
                            <h3 className="admin-label">Preview</h3>
                            <div className="flex gap-4 rounded-md border border-line bg-subtle p-4 max-sm:flex-col">
                                {cover ? <img src={cover} alt="" className="h-32 w-full rounded-md object-cover sm:w-32" /> : <span className="grid h-32 w-full place-items-center rounded-md bg-fill sm:w-32"><ImageIcon className="size-5 text-faint" /></span>}
                                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><p className="font-semibold">{selected.name}</p><p className="mt-1">{tagline || <span className="text-faint">No tagline yet</span>}</p><p className="mt-1 text-soft">{description || <span className="text-faint">No description yet</span>}</p></div>
                            </div>
                        </div>
                    </div>}
                </AdminListDetail>
            </AdminCard>}
            {dirty && <AdminSaveBar className="admin-savebar-sticky" saving={saving} disabled={loading} onSave={() => void save()} onDiscard={cancel} error={error} />}
        </AdminPage>
    );
}
