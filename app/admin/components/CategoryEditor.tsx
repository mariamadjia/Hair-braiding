"use client";

import { useState, useEffect } from "react";
import type { BookingCategory, CategoriesData, SubcategorySummary } from "@/lib/booking-types";
import { slugify } from "../utils";
import { EyeOff, Plus } from "lucide-react";
import { AdminAlert, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminLoading, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { MultiImageUploader } from "./MultiImageUploader";
import { galleryApi } from "@/lib/api/gallery";
import { fromProxyUrl, toProxyUrl } from "@/lib/utils/image";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { ServicesSaveBar } from "./ServicesSaveBar";

type Selection =
    | { type: "root" }
    | { type: "category"; catSlug: string }
    | { type: "subcategory"; catSlug: string; subSlug: string };

export function CategoryEditor({ cat, token, headers, mutate, setSelection, onLoadSubcategorySummaries, onLoadSubcategoryDetail, isLoadingSubcategorySummaries, onSubcategoryCreated, onSubcategoryDeleted, onSubcategorySummariesRefresh }: {
    cat: BookingCategory;
    token: string;
    headers: Record<string, string>;
    mutate: (method: string, path: string, body?: object) => Promise<any>;
    setSelection: (s: Selection) => void;
    onLoadSubcategorySummaries: (categorySlug: string, token: string) => Promise<SubcategorySummary[]>;
    onLoadSubcategoryDetail: (slug: string, token: string) => Promise<any>;
    isLoadingSubcategorySummaries: boolean;
    onSubcategoryCreated?: (categorySlug: string, summary: SubcategorySummary) => void;
    onSubcategoryDeleted?: (categorySlug: string, subSlug: string) => void;
    onSubcategorySummariesRefresh?: (categorySlug: string) => Promise<any>;
}) {
    const [name, setName] = useState(cat.name);
    const [serviceTagline, setServiceTagline] = useState(cat.serviceTagline ?? "");
    const [serviceDescription, setServiceDescription] = useState(cat.serviceDescription ?? "");
    const [nameError, setNameError] = useState("");
    const [images, setImages] = useState<string[]>(() =>
        (cat.flippingImages ?? []).map(toProxyUrl)
    );
    const [dirty, setDirty] = useState(false);
    const [addingSub, setAddingSub] = useState(false);
    const [newSubName, setNewSubName] = useState("");
    const [saving, setSaving] = useState(false);
    const [loadingCategory, setLoadingCategory] = useState(false);
    const [reorderingSubcategories, setReorderingSubcategories] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [subSummaries, setSubSummaries] = useState<SubcategorySummary[]>([]);
    const [savedCategory, setSavedCategory] = useState(() => ({
        name: cat.name,
        serviceTagline: cat.serviceTagline ?? "",
        serviceDescription: cat.serviceDescription ?? "",
        images: (cat.flippingImages ?? []).map(toProxyUrl),
    }));

    useEffect(() => { 
        setName(cat.name); 
        setServiceTagline(cat.serviceTagline ?? "");
        setServiceDescription(cat.serviceDescription ?? "");
        setNameError("");
        setImages((cat.flippingImages ?? []).map(toProxyUrl));
        setSavedCategory({ name: cat.name, serviceTagline: cat.serviceTagline ?? "", serviceDescription: cat.serviceDescription ?? "", images: (cat.flippingImages ?? []).map(toProxyUrl) });
        setDirty(false); 

        // Fetch the full category detail from the admin endpoint so we always
        // show the real backend flippingImages, not a stale or empty summary.
        const fetchCategoryDetail = async () => {
            if (!cat.slug) return;

            setLoadingCategory(true);
            try {
                const response = await fetch(`/api/admin/categories/${cat.slug}`, {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    cache: "no-store",
                    signal: AbortSignal.timeout(15000)
                });

                if (!response.ok) {
                    return;
                }

                const detail = await response.json();
                const persistedImages = Array.isArray(detail.flippingImages) && detail.flippingImages.length > 0
                    ? detail.flippingImages
                    : (detail.galleryImages ?? []).map((image: { imageUrl?: string }) => image.imageUrl).filter(Boolean);
                const proxiedImages = persistedImages.map((url: string) => {
                    const proxied = toProxyUrl(url);
                    return proxied;
                });
                setImages(proxiedImages);
                setServiceTagline(detail.serviceTagline ?? "");
                setServiceDescription(detail.serviceDescription ?? "");
                setSavedCategory({ name: detail.name ?? cat.name, serviceTagline: detail.serviceTagline ?? "", serviceDescription: detail.serviceDescription ?? "", images: proxiedImages });
            } catch (error) {
                console.error('[CategoryEditor] Failed to fetch category detail:', error);
            } finally {
                setLoadingCategory(false);
            }
        };

        fetchCategoryDetail();
    }, [cat.slug, cat.id, token]);

    // Load subcategory summaries when category is selected
    useEffect(() => {
        const loadSubs = async () => {
            if (cat.slug) {
                const summaries = await onLoadSubcategorySummaries(cat.slug, token);
                setSubSummaries(summaries);
            }
        };
        loadSubs();
    }, [cat.slug, token, onLoadSubcategorySummaries]);

    const validateName = (value: string) => {
        if (!value.trim()) {
            setNameError("Enter a name.");
            return false;
        }
        if (value.trim().length < 2) {
            setNameError("Use at least 2 characters.");
            return false;
        }
        setNameError("");
        return true;
    };

    const handleNameChange = (value: string) => {
        setName(value);
        setDirty(true);
        setErrorMessage(null);
        validateName(value);
    };

    // Lets the menu warn before leaving with unsaved changes.
    useEffect(() => {
        document.documentElement.dataset.servicesDirty = String(dirty);
        return () => { delete document.documentElement.dataset.servicesDirty; };
    }, [dirty]);

    // Escape goes back to all services
    useEffect(() => {
        const handleKeyDown = async (e: KeyboardEvent) => {
            // An open dialog or menu handles its own keys.
            if (e.defaultPrevented || e.key !== 'Escape' || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
            e.preventDefault();
            if (dirty && !(await confirmDiscard("your changes to this category"))) return;
            setSelection({ type: "root" });
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [dirty, name, images, cat, setSelection]);

    const guardedSetSelection = async (next: Selection) => {
        if (saving) {
            setErrorMessage("Wait for the current change to finish.");
            return;
        }
        if (dirty && !(await confirmDiscard("your changes to this category"))) return;
        setSelection(next);
    };

    const save = async () => {
        if (saving) return; // Prevent concurrent mutations
        
        // Validate name
        if (!validateName(name)) {
            setErrorMessage("Check the category name.");
            return;
        }
        
        if (images.length < 3) {
            setErrorMessage("Add at least 3 photos.");
            return;
        }
        if (images.length > 5) {
            setErrorMessage("Use 5 photos or fewer.");
            return;
        }
        if (!cat.id) {
            setErrorMessage("The photos could not be saved. Refresh the page and try again.");
            return;
        }

        setSaving(true);
        setErrorMessage(null);
        try {
            // Save category name separately
            await mutate("PUT", `/${cat.slug}`, {
                name,
                serviceTagline,
                serviceDescription,
            });

            // Save photos using the same dedicated endpoint as Gallery admin
            const backendUrls = images
                .map(fromProxyUrl)
                .filter((url): url is string => Boolean(url));

            await galleryApi.updateCategoryFlippingImages(cat.id, backendUrls);

            // Only update local state after server confirms
            setImages(backendUrls.map(toProxyUrl));
            setSavedCategory({ name, serviceTagline, serviceDescription, images: backendUrls.map(toProxyUrl) });
            setDirty(false);
            setSuccessMessage("Category saved.");
            setTimeout(() => setSuccessMessage(null), 3000);
        } catch (error) {
            console.error("Failed to save category:", error);
            let errorMessage = "The category could not be saved. Try again.";
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = "Check your connection and try again.";
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = "You have been signed out. Sign in again.";
                } else if (error.message.includes('404')) {
                    errorMessage = "This category no longer exists.";
                } else if (error.message.includes('409')) {
                    errorMessage = "A category with this name already exists.";
                } else if (error.message.includes('413')) {
                    errorMessage = "The photos are too large. Use smaller ones.";
                }
            }
            
            setErrorMessage(errorMessage);
            // Re-fetch to ensure state is consistent
            const response = await fetch(`/api/admin/categories/${cat.slug}`, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                cache: "no-store",
            });
            if (response.ok) {
                const detail = await response.json();
                setName(detail.name);
                setServiceTagline(detail.serviceTagline ?? "");
                setServiceDescription(detail.serviceDescription ?? "");
                setImages((detail.flippingImages ?? []).map(toProxyUrl));
            }
        } finally {
            setSaving(false);
        }
    };

    const addSub = async () => {
        if (!newSubName.trim()) return;
        if (saving) return; // Prevent concurrent mutations
        setSaving(true);
        setErrorMessage(null);
        try {
            const created = await mutate("POST", `/${cat.slug}/subcategories`, { name: newSubName.trim(), categoryId: cat.id });
            setNewSubName("");
            setAddingSub(false);
            if (created && (created.slug || created.name)) {
                const summary: SubcategorySummary = { id: created.id, name: created.name, slug: created.slug ?? slugify(newSubName), displayOrder: created.displayOrder };
                onSubcategoryCreated?.(cat.slug, summary);
                setSubSummaries(prev => [...prev, summary]);
                setSuccessMessage(`“${created.name}” added.`);
                setTimeout(() => setSuccessMessage(null), 3000);
            } else {
                const fresh = await onSubcategorySummariesRefresh?.(cat.slug);
                if (fresh) setSubSummaries(fresh);
            }
        } catch (error) {
            console.error("Failed to add subcategory:", error);
            let errorMessage = "The style could not be added. Try again.";
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = "Check your connection and try again.";
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = "You have been signed out. Sign in again.";
                } else if (error.message.includes('409')) {
                    errorMessage = "A style with this name already exists.";
                }
            }
            
            setErrorMessage(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    const hideSub = async (sub: SubcategorySummary) => {
        if (!(await confirmAction({ title: `Hide “${sub.name}”?`, description: "Customers won’t see or book it. Its prices, photos and existing bookings are kept, and you can show it again from the Services page.", confirmLabel: "Hide" }))) return;
        if (saving) return; // Prevent concurrent mutations
        setSaving(true);
        setErrorMessage(null);
        try {
            await mutate("POST", "/visibility", { type: "style", id: sub.id, visible: false });
            // Only update local state after the server confirms
            onSubcategoryDeleted?.(cat.slug, sub.slug);
            setSubSummaries(prev => prev.filter(s => s.slug !== sub.slug));
            setSuccessMessage(`“${sub.name}” is hidden. You can show it again from the Services page.`);
            setTimeout(() => setSuccessMessage(null), 6000);
        } catch {
            setErrorMessage(`“${sub.name}” could not be hidden. Try again.`);
            // Refresh to ensure state is consistent
            const fresh = await onSubcategorySummariesRefresh?.(cat.slug);
            if (fresh) setSubSummaries(fresh);
        } finally {
            setSaving(false);
        }
    };

    const moveSubcategory = async (index: number, target: number) => {
        if (
            index === target ||
            target < 0 ||
            target >= subSummaries.length ||
            reorderingSubcategories
        ) {
            return;
        }

        const previous = [...subSummaries];
        const reordered = [...subSummaries];
        const [movedSubcategory] = reordered.splice(index, 1);
        reordered.splice(target, 0, movedSubcategory);

        const subcategoryIds = reordered
            .map((subcategory) => subcategory.id)
            .filter((id): id is number => id !== undefined);

        if (subcategoryIds.length !== reordered.length) {
            setErrorMessage("The new order could not be saved. Refresh the page and try again.");
            return;
        }

        setSubSummaries(
            reordered.map((subcategory, displayOrder) => ({
                ...subcategory,
                displayOrder,
            }))
        );
        setReorderingSubcategories(true);
        setErrorMessage(null);

        try {
            const response = await fetch("/api/admin/subcategories/reorder", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(subcategoryIds),
            });

            if (!response.ok) {
                throw new Error(`Unable to reorder subcategories: ${response.status}`);
            }

            const fresh = await onSubcategorySummariesRefresh?.(cat.slug);
            if (fresh) {
                setSubSummaries(fresh);
            }
            setSuccessMessage("Order saved.");
            setTimeout(() => setSuccessMessage(null), 3000);
        } catch (error) {
            console.error("Failed to reorder subcategories:", error);
            setSubSummaries(previous);
            setErrorMessage("The new order could not be saved, so the old order is back.");
        } finally {
            setReorderingSubcategories(false);
        }
    };

    const openStyle = async (slug: string) => {
        await onLoadSubcategoryDetail(slug, token);
        setSelection({ type: "subcategory", catSlug: cat.slug, subSlug: slug });
    };
    const photosReady = images.length >= 3 && images.length <= 5;

    return (
        <AdminPage>
            <AdminPageHeader back={{ label: "All services", onClick: () => void guardedSetSelection({ type: "root" }) }} title={cat.name} description="Edit this category and the styles in it." />
            {successMessage && <AdminAlert tone="success">{successMessage}</AdminAlert>}
            {errorMessage && !addingSub && <AdminAlert tone="error" onDismiss={() => setErrorMessage(null)}>{errorMessage}</AdminAlert>}

            {loadingCategory ? <AdminCard><AdminLoading label="Loading category…" /></AdminCard> : (
                <AdminCard>
                    <AdminCardHeader title="Category details" />
                    <div className="admin-card-body space-y-5">
                        <AdminField label="Name" required error={nameError} hint={`${name.length}/100`} className="max-w-lg">
                            <input className="admin-input" value={name} maxLength={100} aria-invalid={Boolean(nameError)} onChange={(e) => handleNameChange(e.target.value)} />
                        </AdminField>
                        <div>
                            <p className="admin-label">Photos<span className="admin-required" aria-hidden="true"> *</span></p>
                            <MultiImageUploader images={images} token={token} categoryId={cat.id} large onChange={(urls: string[]) => { setImages(urls); setDirty(true); setErrorMessage(null); }} />
                            <p className={photosReady ? "admin-helper" : "admin-field-error"}>{photosReady ? `${images.length} of 5 photos. Customers see these in the gallery.` : images.length < 3 ? `Add ${3 - images.length} more. A category needs 3 to 5 photos.` : `Remove ${images.length - 5}. A category can have 5 photos at most.`}</p>
                        </div>
                    </div>
                </AdminCard>
            )}

            <AdminCard>
                <AdminCardHeader title="Styles" description={subSummaries.length > 1 ? "Drag a style to change the order on your website." : undefined} actions={<AdminButton onClick={() => { setErrorMessage(null); setAddingSub(true); }}><Plus />New style</AdminButton>} />
                {isLoadingSubcategorySummaries ? <AdminLoading label="Loading styles…" /> : subSummaries.length === 0 ? <AdminEmptyState title="No styles yet" description="Add the first style in this category." /> : (
                    <SortableList items={subSummaries} getId={sub => sub.id ?? sub.slug} getLabel={sub => sub.name} onReorder={(_, meta) => void moveSubcategory(meta.fromIndex, meta.toIndex)} disabled={reorderingSubcategories} ariaLabel={`${cat.name} style order`} className="divide-y divide-line" itemClassName="relative flex items-center gap-2 bg-surface py-2 pl-2 pr-3 last:rounded-b-lg hover:bg-subtle sm:gap-3 sm:pl-3 sm:pr-4">
                        {sub => <>
                            <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />
                            <button type="button" onClick={() => void openStyle(sub.slug)} className="min-h-10 min-w-0 flex-1 truncate text-left font-medium">{sub.name}</button>
                            <AdminButton size="sm" onClick={() => void openStyle(sub.slug)} aria-label={`Edit ${sub.name}`}>Edit</AdminButton>
                            <AdminMenu label={`More actions for ${sub.name}`}><AdminMenuItem onClick={() => void hideSub(sub)}><EyeOff />Hide from website</AdminMenuItem></AdminMenu>
                        </>}
                    </SortableList>
                )}
            </AdminCard>

            {addingSub && <AdminDialog size="sm" title="New style" description={`In ${cat.name}`} busy={saving} onClose={() => setAddingSub(false)} onSubmit={(event) => { event.preventDefault(); void addSub(); }} bodyClassName="space-y-4" footer={<>
                <AdminButton type="button" disabled={saving} onClick={() => setAddingSub(false)}>Cancel</AdminButton>
                <AdminButton type="submit" variant="primary" loading={saving} disabled={!newSubName.trim()}>Add style</AdminButton>
            </>}>
                {errorMessage && <AdminAlert tone="error">{errorMessage}</AdminAlert>}
                <AdminField label="Name" required hint="You can add photos, sizes and prices next."><input autoFocus required className="admin-input" value={newSubName} onChange={(e) => setNewSubName(e.target.value)} /></AdminField>
            </AdminDialog>}

            <ServicesSaveBar
                visible={dirty}
                saving={saving}
                disabled={!photosReady || Boolean(nameError)}
                onSave={() => void save()}
                onDiscard={() => {
                    setName(savedCategory.name);
                    setServiceTagline(savedCategory.serviceTagline);
                    setServiceDescription(savedCategory.serviceDescription);
                    setImages(savedCategory.images);
                    setNameError("");
                    setErrorMessage(null);
                    setDirty(false);
                }}
            />
        </AdminPage>
    );
}
