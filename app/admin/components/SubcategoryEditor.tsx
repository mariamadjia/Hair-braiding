"use client";

import LengthFigure from "@/components/LengthFigure";
import { useState, useEffect } from "react";
import type { BookingCategory, BookingSubcategory, CategoriesData, BookingItem } from "@/lib/booking-types";
import { emptyItem } from "../utils";
import { formatPrice } from "@/lib/utils/price";
import { API_BASE_URL } from "@/lib/config/api";
import type { GalleryImage } from "@/lib/types/gallery";
import { toProxyUrl } from "@/lib/utils/image";
import { ItemForm } from "./ItemForm";
import { AddOnsManager } from "@/components/AddOnsManager";
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminFold, AdminIconButton, AdminPage, AdminPageHeader, AdminPhoto, AdminSwitch, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { validateFile } from "../utils/fileValidation";
import { compressImage } from "../utils/imageCompression";
import type { GuideSettings } from "@/lib/guides";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { ServicesSaveBar } from "./ServicesSaveBar";

function sortItemsBySize(items: BookingItem[]): { item: BookingItem; originalIdx: number }[] {
    return items.map((item, idx) => ({ item, originalIdx: idx })).sort((a, b) => {
        const orderA = a.item.displayOrder ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.item.displayOrder ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.originalIdx - b.originalIdx;
    });
}

function servicePriceLabel(item: BookingItem) {
    const prices = (item.lengthOptions ?? []).map(option => Number((option.price ?? "").replace(/[^0-9.]/g, ""))).filter(Number.isFinite);
    if (!prices.length) return formatPrice(item.price);
    const minimum = Math.min(...prices); const maximum = Math.max(...prices);
    return minimum === maximum ? formatPrice(minimum) : `${formatPrice(minimum)} – ${formatPrice(maximum)}`;
}

type Selection =
    | { type: "root" }
    | { type: "category"; catSlug: string }
    | { type: "subcategory"; catSlug: string; subSlug: string };

export function SubcategoryEditor({ cat, sub, token, headers, mutate, setSelection, onUpdate, data, onSubcategoryUpdate }: {
    cat: BookingCategory;
    sub: BookingSubcategory;
    token: string;
    headers: Record<string, string>;
    mutate: (method: string, path: string, body?: object) => Promise<any>;
    setSelection: (s: Selection) => void;
    onUpdate: (data: CategoriesData) => void;
    data: CategoriesData;
    onSubcategoryUpdate?: (slug: string) => Promise<any>;
}) {
    const [items, setItems] = useState<BookingItem[]>(Array.isArray(sub.items) ? sub.items : []);

    const [name, setName] = useState(sub.name);
    const [savedName, setSavedName] = useState(sub.name);
    const [image, setImage] = useState(sub.image ?? "");
    const [images, setImages] = useState(sub.images ?? []);
    const [dirty, setDirty] = useState(false);
    const [addingItem, setAddingItem] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());
    const [galleryImages, setGalleryImages] = useState<GalleryImage[]>(
        (sub.galleryImages ?? []) as GalleryImage[]
    );
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [bulkFoundationEnabled, setBulkFoundationEnabled] = useState(false);
    const [bulkUseAdjustment, setBulkUseAdjustment] = useState(false);
    const [bulkFoundationAdjustment, setBulkFoundationAdjustment] = useState("0");
    const [bulkSettingsDirty, setBulkSettingsDirty] = useState(false);
    const [applyingFoundations, setApplyingFoundations] = useState(false);
    const [bulkDepositInput, setBulkDepositInput] = useState("");
    const [bulkDepositDirty, setBulkDepositDirty] = useState(false);
    const [applyingDeposit, setApplyingDeposit] = useState(false);
    const [guideSettings, setGuideSettings] = useState<GuideSettings | null>(null);
    const [guidesDirty, setGuidesDirty] = useState(false);
    const [savingGuides, setSavingGuides] = useState(false);
    const [uploadingGuide, setUploadingGuide] = useState<string | null>(null);
    const [editingGuide, setEditingGuide] = useState<"length" | "size" | null>(null);
    const [guideSnapshot, setGuideSnapshot] = useState<GuideSettings | null>(null);
    const [lengthGuideNoteEnabled, setLengthGuideNoteEnabled] = useState(Boolean(sub.lengthGuideNoteEnabled));
    const [lengthGuideNote, setLengthGuideNote] = useState(sub.lengthGuideNote ?? "");
    const [guideNoteSnapshot, setGuideNoteSnapshot] = useState<{ enabled: boolean; note: string } | null>(null);

    const base = `/${cat.slug}/subcategories/${sub.slug}`;
    const guideAuthHeaders: Record<string, string> = token && token !== "cookie-session"
        ? { Authorization: `Bearer ${token}` }
        : {};

    useEffect(() => {
        fetch(`${API_BASE_URL}/api/admin/guides`, { headers: guideAuthHeaders })
            .then(async response => {
                if (!response.ok) throw new Error(`Could not load guide settings (${response.status})`);
                return response.json();
            })
            .then(setGuideSettings)
            .catch(error => setSaveError(error instanceof Error ? error.message : "The guides could not be loaded."));
    }, [token]);

    const updateGuides = (change: (current: GuideSettings) => GuideSettings) => {
        setGuideSettings(current => current ? change(current) : current);
        setGuidesDirty(true);
    };

    const uploadGuideImage = async (file: File, guideKey: string) => {
        const validation = validateFile(file);
        if (!validation.valid) { setSaveError(validation.error); return; }
        setUploadingGuide(guideKey); setSaveError(null);
        try {
            const compressed = await compressImage(file, { maxWidth: 1800, maxHeight: 1800, quality: 0.88, format: "image/webp" });
            const body = new FormData();
            body.append("file", compressed);
            body.append("title", `${guideKey} size guide`);
            const response = await fetch(`${API_BASE_URL}/api/gallery/upload`, { method: "POST", headers: guideAuthHeaders, body });
            if (!response.ok) throw new Error(`Guide upload failed (${response.status})`);
            const uploaded = await response.json();
            if (!uploaded.imageUrl) throw new Error("Upload completed without an image URL.");
            updateGuides(current => ({ ...current, sizes: current.sizes.map(size => size.guideKey === guideKey ? { ...size, imageUrl: uploaded.imageUrl } : size) }));
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "The photo could not be uploaded. Try again.");
        } finally { setUploadingGuide(null); }
    };

    const saveGuideSettings = async (settingsToSave: GuideSettings | null = guideSettings, closeEditor = false) => {
        if (!settingsToSave) return;
        const cleanedNote = lengthGuideNote.trim();
        if (lengthGuideNoteEnabled && !cleanedNote) {
            setSaveError("Enter a note, or turn the note off.");
            return;
        }
        if (cleanedNote.length > 500) {
            setSaveError("Use 500 characters or fewer for the note.");
            return;
        }
        setSavingGuides(true); setSaveError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/api/admin/guides`, {
                method: "PUT", headers: { "Content-Type": "application/json", ...guideAuthHeaders }, body: JSON.stringify(settingsToSave)
            });
            if (!response.ok) {
                const detail = await response.text();
                throw new Error(detail || `Could not save guide settings (${response.status})`);
            }
            const savedSettings = await response.json();
            await mutate("PUT", base, {
                lengthGuideNoteEnabled,
                lengthGuideNote: cleanedNote,
                subcategoryId: sub.id,
            });
            await onSubcategoryUpdate?.(sub.slug);
            setGuideSettings(savedSettings); setGuideSnapshot(savedSettings); setGuidesDirty(false);
            setLengthGuideNote(cleanedNote);
            setGuideNoteSnapshot({ enabled: lengthGuideNoteEnabled, note: cleanedNote });
            if (closeEditor) { setEditingGuide(null); setGuideSnapshot(null); setGuideNoteSnapshot(null); }
            setSaveSuccess("Guide saved.");
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) { setSaveError(error instanceof Error ? error.message : "The guide could not be saved. Try again."); }
        finally { setSavingGuides(false); }
    };

    const toggleGuide = (kind: "length" | "size") => {
        if (!guideSettings || savingGuides) return;
        const next = kind === "length"
            ? { ...guideSettings, lengthGuideEnabled: !guideSettings.lengthGuideEnabled }
            : { ...guideSettings, sizeGuideEnabled: !guideSettings.sizeGuideEnabled };
        setGuideSettings(next);
        void saveGuideSettings(next);
    };

    const openGuideEditor = (kind: "length" | "size") => {
        if (!guideSettings) return;
        setSaveError(null);
        setGuideSnapshot(structuredClone(guideSettings));
        setGuideNoteSnapshot({ enabled: lengthGuideNoteEnabled, note: lengthGuideNote });
        setEditingGuide(kind);
    };

    const cancelGuideEditor = async () => {
        if (uploadingGuide) return;
        if (guidesDirty && !(await confirmDiscard("your changes to this guide"))) return;
        if (guideSnapshot) setGuideSettings(guideSnapshot);
        if (guideNoteSnapshot) {
            setLengthGuideNoteEnabled(guideNoteSnapshot.enabled);
            setLengthGuideNote(guideNoteSnapshot.note);
        }
        setGuidesDirty(false); setEditingGuide(null); setGuideSnapshot(null);
        setGuideNoteSnapshot(null);
    };

    useEffect(() => {
        setName(sub.name);
        setSavedName(sub.name);
        setImage(sub.image ?? "");
        setLengthGuideNoteEnabled(Boolean(sub.lengthGuideNoteEnabled));
        setLengthGuideNote(sub.lengthGuideNote ?? "");
        setDirty(false);
        const nextItems = Array.isArray(sub.items) ? sub.items : [];
        setItems(nextItems);
        const allFoundationsEnabled = nextItems.length > 0 && nextItems.every(item => item.foundationChoicesEnabled);
        setBulkFoundationEnabled(allFoundationsEnabled);
        if (allFoundationsEnabled) {
            const adjustments = new Set(nextItems.map(item => item.knotlessPriceAdjustment || "0"));
            const sharedAdjustment = adjustments.size === 1 ? adjustments.values().next().value ?? "0" : "0";
            const allUseAdjustmentMode = nextItems.every(item => (item.knotlessPricingMode ?? "ADJUSTMENT") === "ADJUSTMENT");
            setBulkFoundationAdjustment(sharedAdjustment);
            setBulkUseAdjustment(allUseAdjustmentMode && Number(sharedAdjustment) > 0);
        } else {
            setBulkUseAdjustment(false);
        }
        const depositOverrides = new Set(nextItems.map(item => item.depositOverrideCents ?? null));
        const sharedDeposit = depositOverrides.size === 1 ? depositOverrides.values().next().value : null;
        setBulkDepositInput(typeof sharedDeposit === "number" ? (sharedDeposit / 100).toFixed(2) : "");
        setBulkDepositDirty(false);
        setBulkSettingsDirty(false);
        // Seed gallery images from the already-loaded subcategory detail (no extra fetch)
        const preloaded = (sub.galleryImages ?? []) as GalleryImage[];
        setGalleryImages(preloaded);
        if (preloaded.length > 0) {
            setImages(preloaded.map(img => img.imageUrl));
        } else {
            setImages(sub.images ?? []);
        }
    }, [sub.slug, sub.galleryImages, sub.items]);

    // Lets the menu warn before leaving with unsaved changes.
    useEffect(() => {
        document.documentElement.dataset.servicesDirty = String(dirty || bulkSettingsDirty);
        return () => { delete document.documentElement.dataset.servicesDirty; };
    }, [dirty, bulkSettingsDirty]);

    useEffect(() => {
        const beforeUnload = (event: BeforeUnloadEvent) => {
            if (dirty || bulkSettingsDirty) event.preventDefault();
        };
        window.addEventListener("beforeunload", beforeUnload);
        return () => window.removeEventListener("beforeunload", beforeUnload);
    }, [dirty, bulkSettingsDirty]);

    // When cache refreshes after a POST, sync real backend IDs into local items state
    useEffect(() => {
        if (Array.isArray(sub.items) && sub.items.length > 0) {
            setItems(prev => {
                const localMissingIds = prev.some(item => !item.id);
                const backendHasIds = sub.items.every(item => item.id);
                if (localMissingIds && backendHasIds) return sub.items;
                return prev;
            });
        }
    }, [sub.items]);

    const uploadGalleryImage = async (file: File) => {
        if (saving) {
            setSaveError("Wait for the current change to finish.");
            return;
        }
        
        // Validate file before uploading
        const validation = validateFile(file);
        if (!validation.valid) {
            setSaveError(validation.error);
            return;
        }
        
        setSaving(true);
        setSaveError(null);
        try {
            if (!cat.id || !sub.id) {
                throw new Error('Category or subcategory ID is missing');
            }
            
            // Compress image before uploading
            const compressedFile = await compressImage(file, {
                maxWidth: 1920,
                maxHeight: 1920,
                quality: 0.85,
                format: 'image/webp'
            });
            
            const formData = new FormData();
            formData.append('file', compressedFile);
            formData.append('categoryId', cat.id.toString());
            formData.append('subcategoryId', sub.id.toString());
            formData.append('title', `${sub.name} - ${compressedFile.name}`);
            
            const response = await fetch(`${API_BASE_URL}/api/gallery/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            
            if (!response.ok) {
                throw new Error('Failed to upload image');
            }
            
            // Re-fetch gallery images for this subcategory only
            const galleryResponse = await fetch(`${API_BASE_URL}/api/gallery/subcategory/${sub.id}`);
            if (galleryResponse.ok) {
                const freshGallery = await galleryResponse.json();
                setGalleryImages(freshGallery);
                const galleryUrls = freshGallery.map((img: GalleryImage) => img.imageUrl);
                setImages(galleryUrls);
            }

            // Refresh parent subcategory detail so image/subcategory state stays in sync
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub) {
                setImage(freshSub.image ?? "");
                setItems(Array.isArray(freshSub.items) ? freshSub.items : []);
                const freshGalleryImages = (freshSub.galleryImages ?? []) as GalleryImage[];
                setGalleryImages(freshGalleryImages);
                setImages(freshGalleryImages.length > 0 ? freshGalleryImages.map((img) => img.imageUrl) : (freshSub.images ?? []));
            }
            setSaveSuccess("Photo added.");
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            console.error('Failed to upload image:', error);
            let errorMessage = 'The photo could not be uploaded. Try again.';
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = 'Check your connection and try again.';
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = 'You have been signed out. Sign in again.';
                } else if (error.message.includes('413')) {
                    errorMessage = 'The photo is too large. Use one under 5 MB.';
                } else if (error.message.includes('415')) {
                    errorMessage = 'Use a JPG, PNG or WebP photo.';
                }
            }
            
            setSaveError(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    const deleteGalleryImage = async (imageId: number) => {
        if (!(await confirmAction({ title: 'Delete this photo?', description: 'It is removed from the gallery and every page of your website. This can’t be undone.', confirmLabel: 'Delete photo', danger: true }))) {
            return;
        }
        if (saving) {
            setSaveError("Wait for the current change to finish.");
            return;
        }
        setSaving(true);
        setSaveError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/api/gallery/${imageId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            
            if (!response.ok) {
                throw new Error('Failed to delete image');
            }
            
            // Re-fetch gallery images for this subcategory only
            const galleryResponse = await fetch(`${API_BASE_URL}/api/gallery/subcategory/${sub.id}`);
            if (galleryResponse.ok) {
                const freshGallery = await galleryResponse.json();
                setGalleryImages(freshGallery);
                const galleryUrls = freshGallery.map((img: GalleryImage) => img.imageUrl);
                setImages(galleryUrls);
            }

            // Refresh parent subcategory detail so image/subcategory state stays in sync
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub) {
                setImage(freshSub.image ?? "");
                setItems(Array.isArray(freshSub.items) ? freshSub.items : []);
                const freshGalleryImages = (freshSub.galleryImages ?? []) as GalleryImage[];
                setGalleryImages(freshGalleryImages);
                setImages(freshGalleryImages.length > 0 ? freshGalleryImages.map((img) => img.imageUrl) : (freshSub.images ?? []));
            }
            setSaveSuccess("Photo deleted.");
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            console.error('Failed to delete image:', error);
            let errorMessage = 'The photo could not be deleted. Try again.';
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = 'Check your connection and try again.';
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = 'You have been signed out. Sign in again.';
                } else if (error.message.includes('404')) {
                    errorMessage = 'This photo was already deleted.';
                }
            }
            
            setSaveError(errorMessage);
            // Re-fetch to ensure state is consistent
            const galleryResponse = await fetch(`${API_BASE_URL}/api/gallery/subcategory/${sub.id}`);
            if (galleryResponse.ok) {
                const freshGallery = await galleryResponse.json();
                setGalleryImages(freshGallery);
                const galleryUrls = freshGallery.map((img: GalleryImage) => img.imageUrl);
                setImages(galleryUrls);
            }
        } finally {
            setSaving(false);
        }
    };

    const guardedSetSelection = async (next: Selection) => {
        if (saving) {
            setSaveError("Wait for the current change to finish.");
            return;
        }
        if ((dirty || bulkSettingsDirty) && !(await confirmDiscard("your changes to this style"))) return;
        setSelection(next);
    };

    const save = async () => {
        if (saving) throw new Error("Another change is still being saved.");
        if (!name.trim()) {
            setSaveError("Enter a name.");
            return;
        }
        setSaving(true);
        setSaveError(null);
        try {
            await mutate("PUT", base, { name, image, displayOrder: sub.displayOrder?.toString(), subcategoryId: sub.id });
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) setItems(freshSub.items);
            
            // Update the selection with the potentially new slug
            if (freshSub?.slug && freshSub.slug !== sub.slug) {
                // Slug changed, update selection
                setSelection({
                    type: "subcategory",
                    catSlug: cat.slug,
                    subSlug: freshSub.slug
                });
            }
            
            // Only update local state after server confirms
            setSavedName(freshSub?.name ?? name);
            setDirty(false);
            setSaveSuccess("Style saved.");
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            console.error("Failed to save subcategory:", error);
            let errorMessage = "The style could not be saved. Try again.";
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = "Check your connection and try again.";
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = "You have been signed out. Sign in again.";
                } else if (error.message.includes('404')) {
                    errorMessage = "This style no longer exists.";
                } else if (error.message.includes('409')) {
                    errorMessage = "A style with this name already exists.";
                }
            }
            
            setSaveError(errorMessage);
            // Re-fetch to ensure state is consistent
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub) {
                setName(freshSub.name);
                setImage(freshSub.image ?? "");
            }
        } finally {
            setSaving(false);
        }
    };

    const saveItem = async (item: BookingItem, itemId: number | null) => {
        if (saving) throw new Error("Another change is still being saved.");
        if (!item.name?.trim()) {
            setSaveError("Enter a size name.");
            throw new Error("Enter a size name.");
        }
        const options = item.lengthOptions ?? [];
        const pricePattern = /^\$?\d+(?:\.\d{1,2})?$/;
        if (!item.price?.trim() && options.length === 0) throw new Error("Add a price or at least one length.");
        if (item.price?.trim() && !pricePattern.test(item.price.trim())) throw new Error("Enter a valid price.");
        if (item.foundationChoicesEnabled && (item.knotlessPricingMode ?? "ADJUSTMENT") === "ADJUSTMENT"
                && !pricePattern.test((item.knotlessPriceAdjustment || "").trim())) {
            throw new Error("Enter a valid extra for knotless.");
        }
        const normalizedNames = options.map(option => option.name?.trim().toLowerCase() ?? "");
        if (options.some(option => !option.name?.trim() || !option.price?.trim() || !pricePattern.test(option.price.trim()))) {
            throw new Error("Every length needs a name and a valid price.");
        }
        if (item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE"
                && options.some(option => !option.knotlessPrice?.trim() || !pricePattern.test(option.knotlessPrice.trim()))) {
            throw new Error("Every length needs a valid knotless price.");
        }
        if (new Set(normalizedNames).size !== normalizedNames.length) throw new Error("Each length needs a different name.");
        setSaving(true);
        setSaveError(null);
        try {
            if (itemId !== null) {
                await mutate("PUT", `${base}/items`, { item, itemId, subcategoryId: sub.id });
                setItems(prev => prev.map(existing => existing.id === itemId ? { ...item, id: itemId } : existing));
                setEditingId(null);
                setSaveSuccess("Size saved.");
                setTimeout(() => setSaveSuccess(null), 3000);
                const freshSub = await onSubcategoryUpdate?.(sub.slug);
                if (freshSub?.items) setItems(freshSub.items);
            } else {
                const createdItem = await mutate("POST", `${base}/items`, { ...item, subcategoryId: sub.id });
                // Only update local state after server confirms
                setItems(prev => [...prev, createdItem ?? item]);
                setAddingItem(false);
                setSaveSuccess("Size added.");
                setTimeout(() => setSaveSuccess(null), 3000);
                const freshSub = await onSubcategoryUpdate?.(sub.slug);
                if (freshSub?.items) setItems(freshSub.items);
            }
        } catch (error) {
            console.error("Failed to save item:", error);
            let errorMessage = "The size could not be saved. Try again.";
            
            if (error instanceof Error) {
                if (error.message.includes('network') || error.message.includes('fetch')) {
                    errorMessage = "Check your connection and try again.";
                } else if (error.message.includes('401') || error.message.includes('403')) {
                    errorMessage = "You have been signed out. Sign in again.";
                } else if (error.message.includes('404')) {
                    errorMessage = "This style no longer exists.";
                } else if (error.message.includes('409')) {
                    errorMessage = "A size with this name already exists.";
                }
            }
            
            setSaveError(errorMessage);
            // Re-fetch to ensure state is consistent
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) {
                setItems(freshSub.items);
            }
            throw error;
        } finally {
            setSaving(false);
        }
    };

    const applyFoundationToAllSizes = async () => {
        const persistedItems = items.filter((item): item is BookingItem & { id: number } => typeof item.id === "number");
        if (!persistedItems.length || applyingFoundations || saving) return;
        const pricePattern = /^\d+(?:\.\d{1,2})?$/;
        const adjustment = bulkFoundationAdjustment.trim();
        if (bulkFoundationEnabled && bulkUseAdjustment
                && (!pricePattern.test(adjustment) || Number(adjustment) <= 0)) {
            setSaveError("Enter an extra for knotless above $0.");
            return;
        }

        setApplyingFoundations(true);
        setSaveError(null);
        try {
            const updatedItems = persistedItems.map(item => ({
                ...item,
                foundationChoicesEnabled: bulkFoundationEnabled,
                knotlessPriceAdjustment: bulkFoundationEnabled && bulkUseAdjustment ? adjustment : "0",
                knotlessPricingMode: "ADJUSTMENT" as const,
            }));
            await Promise.all(updatedItems.map(item =>
                mutate("PUT", `${base}/items`, { item, itemId: item.id, subcategoryId: sub.id })
            ));
            setItems(previous => previous.map(item => {
                const updated = updatedItems.find(candidate => candidate.id === item.id);
                return updated ?? item;
            }));
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) setItems(freshSub.items);
            setBulkSettingsDirty(false);
            setSaveSuccess(`Regular and knotless turned ${bulkFoundationEnabled ? "on" : "off"} for all ${updatedItems.length} sizes.`);
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "The knotless setting could not be saved. Try again.");
        } finally {
            setApplyingFoundations(false);
        }
    };

    const applyDepositToAllSizes = async () => {
        const persistedItems = items.filter((item): item is BookingItem & { id: number } => typeof item.id === "number");
        if (!persistedItems.length || applyingDeposit || saving) return;
        const raw = bulkDepositInput.trim();
        const amount = raw === "" ? null : Number(raw);
        if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1000)) {
            setSaveError("Enter a deposit from $0 to $1,000, or leave it empty to use the salon default.");
            return;
        }
        const depositCents = amount === null ? null : Math.round(amount * 100);
        setApplyingDeposit(true);
        setSaveError(null);
        try {
            const settingsResponse = await fetch("/api/admin/pricing/deposits", { headers, cache: "no-store" });
            const settings = await settingsResponse.json().catch(() => ({}));
            if (!settingsResponse.ok) throw new Error(settings.error || "The deposit settings could not be loaded. Try again.");
            const response = await fetch("/api/admin/pricing/deposits", {
                method: "PUT",
                headers: { "Content-Type": "application/json", ...headers },
                body: JSON.stringify({
                    version: settings.version,
                    defaultDepositCents: settings.defaultDepositCents,
                    overrides: persistedItems.map(item => ({ serviceId: item.id, version: item.version ?? 0, depositCents })),
                }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || "The deposit could not be saved. Try again.");
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) setItems(freshSub.items);
            setBulkDepositInput(depositCents == null ? "" : (depositCents / 100).toFixed(2));
            setBulkDepositDirty(false);
            setSaveSuccess(`Deposit saved for all ${persistedItems.length} sizes.`);
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "The deposit could not be saved. Try again.");
        } finally {
            setApplyingDeposit(false);
        }
    };

    const deleteItem = async (itemId?: number) => {
        if (!itemId || saving) return;
        const itemName = items.find(item => item.id === itemId)?.name ?? "this size";
        if (!(await confirmAction({ title: `Delete “${itemName}”?`, description: "Its prices and photos are deleted too. This can’t be undone.", confirmLabel: "Delete size", danger: true }))) return;

        setSaving(true);
        setSaveError(null);
        try {
            await mutate("DELETE", `${base}/items/${itemId}`, undefined);
            setItems(previous => previous.filter(item => item.id !== itemId));
            setEditingId(null);
            setExpandedItems(previous => new Set(Array.from(previous).filter(id => id !== itemId)));
            setSaveSuccess("Size deleted.");
            setTimeout(() => setSaveSuccess(null), 3000);
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) setItems(freshSub.items);
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "The size could not be deleted. Try again.");
        } finally {
            setSaving(false);
        }
    };

    const toggleExpand = (itemId?: number) => {
        if (!itemId) return;
        setExpandedItems(prev => {
            const next = new Set(prev);
            if (next.has(itemId)) {
                next.delete(itemId);
            } else {
                next.add(itemId);
            }
            return next;
        });
    };

    const reorderItemTo = async (itemId: number, targetItemId: number) => {
        const ordered = sortItemsBySize(items).map(entry => entry.item);
        const index = ordered.findIndex(item => item.id === itemId);
        const target = ordered.findIndex(item => item.id === targetItemId);
        if (index < 0 || target < 0 || index === target) return;
        const [movedItem] = ordered.splice(index, 1);
        ordered.splice(target, 0, movedItem);
        const reorderedItems = ordered.map((item, displayOrder) => ({ ...item, displayOrder }));
        setItems(reorderedItems);
        setSaving(true); setSaveError(null);
        try {
            const response = await fetch("/api/admin/services/reorder", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ serviceIds: ordered.map(item => item.id) }) });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || "The new order could not be saved. Try again.");
            setSaveSuccess("Order saved.");
        } catch (error) { setSaveError(error instanceof Error ? error.message : "The new order could not be saved. Try again."); const freshSub = await onSubcategoryUpdate?.(sub.slug); if (freshSub?.items) setItems(freshSub.items); }
        finally { setSaving(false); }
    };

    const reorderLengthOption = async (itemId: number, fromIndex: number, toIndex: number) => {
        if (saving || fromIndex === toIndex) return;
        const currentItem = items.find(item => item.id === itemId);
        const currentOptions = currentItem?.lengthOptions ?? [];
        if (!currentItem || fromIndex < 0 || toIndex < 0 || fromIndex >= currentOptions.length || toIndex >= currentOptions.length) return;

        const reorderedOptions = [...currentOptions];
        const [movedOption] = reorderedOptions.splice(fromIndex, 1);
        reorderedOptions.splice(toIndex, 0, movedOption);
        const updatedItem = {
            ...currentItem,
            lengthOptions: reorderedOptions.map((option, displayOrder) => ({ ...option, displayOrder })),
        };

        setItems(previous => previous.map(item => item.id === itemId ? updatedItem : item));
        setSaving(true);
        setSaveError(null);
        try {
            await mutate("PUT", `${base}/items`, { item: updatedItem, itemId, subcategoryId: sub.id });
            setSaveSuccess("Order saved.");
            setTimeout(() => setSaveSuccess(null), 3000);
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "The new order could not be saved. Try again.");
            const freshSub = await onSubcategoryUpdate?.(sub.slug);
            if (freshSub?.items) setItems(freshSub.items);
        } finally {
            setSaving(false);
        }
    };

    const setCoverPhoto = async (imageId: number) => {
        const selected = galleryImages.find(imageItem => imageItem.id === imageId);
        if (!selected) return;
        const ordered = [selected, ...galleryImages.filter(imageItem => imageItem.id !== imageId)];
        setSaving(true); setSaveError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/api/gallery/reorder`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(ordered.map(imageItem => imageItem.id)) });
            if (!response.ok) throw new Error("The cover photo could not be changed. Try again.");
            setGalleryImages(ordered);
            setSaveSuccess("Cover photo updated.");
        } catch (error) { setSaveError(error instanceof Error ? error.message : "The cover photo could not be changed. Try again."); }
        finally { setSaving(false); }
    };

    const totalLengths = items.reduce((acc, i) => acc + (i.lengthOptions?.length ?? 0), 0);
    const adjustmentValid = /^\d+(?:\.\d{1,2})?$/.test(bulkFoundationAdjustment.trim()) && Number(bulkFoundationAdjustment) > 0;
    const noSavedSizes = !items.some(item => item.id);
    const editSize = (id: number | null) => { setSaveError(null); setEditingId(id); setAddingItem(id === null); };
    const editedItem = editingId === null ? undefined : items.find(item => item.id === editingId);
    const guideRows = guideSettings ? [
        { kind: "length" as const, title: "Length guide", note: "Shows where each length falls on the body.", enabled: guideSettings.lengthGuideEnabled, ready: true, status: "Ready" },
        { kind: "size" as const, title: "Size guide", note: "Shows a photo of each size.", enabled: guideSettings.sizeGuideEnabled, ready: guideSettings.sizes.every(size => Boolean(size.imageUrl)), status: guideSettings.sizes.every(size => Boolean(size.imageUrl)) ? "Ready" : `${guideSettings.sizes.filter(size => size.imageUrl).length} of ${guideSettings.sizes.length} photos` },
    ] : [];

    return (
        <AdminPage>
            <AdminPageHeader back={{ label: cat.name, onClick: () => void guardedSetSelection({ type: "category", catSlug: cat.slug }) }} title={sub.name} description={`${plural(items.length, "size")}, ${plural(totalLengths, "length")}, ${plural(galleryImages.length, "photo")}`} />
            {saveSuccess && <AdminAlert tone="success">{saveSuccess}</AdminAlert>}
            {saveError && !editingGuide && !addingItem && !editedItem && <AdminAlert tone="error" onDismiss={() => setSaveError(null)}>{saveError}</AdminAlert>}

            <AdminCard>
                <AdminCardHeader title="Style details" />
                <div className="admin-card-body space-y-5">
                    <AdminField label="Name" required className="max-w-lg"><input className="admin-input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} /></AdminField>
                    <div>
                        <p className="admin-label">Photos</p>
                        <div className="flex flex-wrap gap-3">
                            {galleryImages.map((img, i) => (
                                <AdminPhoto key={img.id} src={toProxyUrl(img.imageUrl)} alt={img.title || `photo ${i + 1}`} badge={i === 0 ? "Cover" : undefined} className="size-32" onRemove={() => void deleteGalleryImage(img.id)}>
                                    {i !== 0 && <button type="button" onClick={() => void setCoverPhoto(img.id)} className="absolute inset-x-1 bottom-1 rounded bg-black/70 py-1 text-xs font-medium text-white hover:bg-black">Use as cover</button>}
                                </AdminPhoto>
                            ))}
                            <AdminAddPhoto busy={saving} busyLabel="Saving…" className="size-32" onFiles={files => void uploadGalleryImage(files[0])} />
                        </div>
                    </div>
                </div>
            </AdminCard>

            <AdminCard>
                <AdminCardHeader title="Sizes" description={items.length > 1 ? "Drag a size to change the order customers see." : undefined} actions={<AdminButton variant="primary" onClick={() => editSize(null)}><Plus />New size</AdminButton>} />
                {items.length === 0 ? <AdminEmptyState title="No sizes yet" description="Add a size with its prices so customers can book this style." /> : (
                    <SortableList items={sortItemsBySize(items)} getId={({ item, originalIdx }) => item.id ?? `new-${originalIdx}`} getLabel={({ item }) => item.name} onReorder={(_, meta) => { if (typeof meta.activeId === "number" && typeof meta.overId === "number") void reorderItemTo(meta.activeId, meta.overId); }} disabled={saving} ariaLabel="Size order" className="divide-y divide-line" itemClassName="relative bg-surface last:rounded-b-lg">
                        {({ item }) => {
                            const open = Boolean(item.id && expandedItems.has(item.id));
                            return <>
                                <div className="flex items-center gap-2 px-2 py-2.5 sm:gap-3 sm:px-3">
                                    <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />
                                    {item.sizePhotos?.[0] && <img src={toProxyUrl(item.sizePhotos[0])} alt="" className="size-10 shrink-0 rounded-md border border-line object-cover max-sm:hidden" />}
                                    <button type="button" onClick={() => toggleExpand(item.id)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                                        <span className="min-w-0"><span className="block truncate font-medium">{item.name}</span><span className="block text-soft"><span className="tabular-nums">{servicePriceLabel(item)}</span> · {item.pricingMode === "BY_LENGTH" ? plural(item.lengthOptions?.length ?? 0, "length") : "Fixed price"}</span></span>
                                        {open ? <ChevronDown className="size-4 shrink-0 text-faint" /> : <ChevronRight className="size-4 shrink-0 text-faint" />}
                                    </button>
                                    <AdminIconButton ghost label={`Edit ${item.name}`} onClick={() => editSize(item.id ?? null)}><Pencil /></AdminIconButton>
                                    <AdminIconButton ghost danger label={`Delete ${item.name}`} disabled={saving} onClick={() => void deleteItem(item.id)}><Trash2 /></AdminIconButton>
                                </div>
                                {open && <div className="space-y-4 border-t border-line bg-subtle px-4 py-4 sm:px-14">
                                    {Boolean(item.sizePhotos?.length) && <div className="flex flex-wrap gap-2">{item.sizePhotos!.map((photo, idx) => <AdminPhoto key={idx} src={toProxyUrl(photo)} alt={`${item.name} photo ${idx + 1}`} className="size-16" />)}</div>}
                                    {item.lengthOptions?.length ? <SortableList items={item.lengthOptions} getId={option => option.id ?? `${item.id}-${option.name ?? "length"}`} getLabel={option => option.name ?? "Length"} onReorder={(_, meta) => { if (item.id) void reorderLengthOption(item.id, meta.fromIndex, meta.toIndex); }} disabled={saving} ariaLabel={`${item.name} length order`} className="divide-y divide-line rounded-md border border-line bg-surface" itemClassName="flex items-center gap-2 bg-surface px-2 py-1 first:rounded-t-md last:rounded-b-md">
                                        {option => <>
                                            <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />
                                            {option.imageUrl && <img src={toProxyUrl(option.imageUrl)} alt="" className="size-8 shrink-0 rounded-md border border-line object-cover" />}
                                            <span className="min-w-0 flex-1 truncate">{option.name}</span>
                                            <span className="pr-2 tabular-nums">{formatPrice(option.price)}</span>
                                        </>}
                                    </SortableList> : <p className="text-soft">One fixed price, no lengths.</p>}
                                </div>}
                            </>;
                        }}
                    </SortableList>
                )}
            </AdminCard>

            {items.length > 0 && <AdminFold title="Settings for all sizes" description="Change knotless and the deposit for every size at once." badge={bulkSettingsDirty || bulkDepositDirty ? <AdminBadge tone="warning">Not saved</AdminBadge> : undefined}>
                <div className="divide-y divide-line px-4 sm:px-5">
                    <section className="space-y-4 py-5">
                        <div className="flex items-center justify-between gap-4"><div><h3 className="font-medium">Offer regular and knotless</h3><p className="text-soft">Customers choose one when they book.</p></div><AdminSwitch label="Offer regular and knotless for all sizes" checked={bulkFoundationEnabled} onChange={value => { setBulkFoundationEnabled(value); setBulkSettingsDirty(true); }} /></div>
                        {bulkFoundationEnabled && <>
                            <div className="flex items-center justify-between gap-4"><div><h3 className="font-medium">Charge extra for knotless</h3><p className="text-soft">Off: knotless costs the same as regular.</p></div><AdminSwitch label="Charge extra for knotless" checked={bulkUseAdjustment} onChange={value => { setBulkUseAdjustment(value); setBulkSettingsDirty(true); }} /></div>
                            {bulkUseAdjustment && <AdminField label="Extra in dollars" required className="max-w-xs"><input required inputMode="decimal" className="admin-input" value={bulkFoundationAdjustment} onChange={event => { setBulkFoundationAdjustment(event.target.value.replace(/[^0-9.]/g, "")); setBulkSettingsDirty(true); }} /></AdminField>}
                        </>}
                        <AdminButton onClick={() => void applyFoundationToAllSizes()} loading={applyingFoundations} disabled={!bulkSettingsDirty || saving || noSavedSizes || (bulkFoundationEnabled && bulkUseAdjustment && !adjustmentValid)}>Apply to {plural(items.length, "size")}</AdminButton>
                    </section>
                    <section className="space-y-4 py-5">
                        <AdminField label="Deposit in dollars" optional hint="Leave empty to use the salon default. Enter 0 for no deposit." className="max-w-xs"><input inputMode="decimal" className="admin-input" value={bulkDepositInput} onChange={event => { setBulkDepositInput(event.target.value.replace(/[^0-9.]/g, "")); setBulkDepositDirty(true); }} /></AdminField>
                        <AdminButton onClick={() => void applyDepositToAllSizes()} loading={applyingDeposit} disabled={!bulkDepositDirty || saving || noSavedSizes}>Apply to {plural(items.length, "size")}</AdminButton>
                    </section>
                </div>
            </AdminFold>}

            {guideSettings && items.length > 0 && <AdminFold title="Customer guides" description="Help customers choose a length and a size.">
                <ul className="divide-y divide-line px-4 sm:px-5">{guideRows.map(row => <li key={row.kind} className="flex flex-wrap items-center gap-3 py-3.5">
                    <div className="min-w-40 flex-1"><p className="flex flex-wrap items-center gap-2 font-medium">{row.title}<AdminBadge tone={row.ready ? "success" : "warning"}>{row.status}</AdminBadge></p><p className="text-soft">{row.note}</p></div>
                    <AdminButton size="sm" onClick={() => openGuideEditor(row.kind)} aria-label={`Edit ${row.title.toLowerCase()}`}>Edit</AdminButton>
                    <AdminSwitch label={`Show the ${row.title.toLowerCase()} to customers`} checked={row.enabled} disabled={savingGuides} onChange={() => toggleGuide(row.kind)} />
                </li>)}</ul>
            </AdminFold>}

            <AddOnsManager sub={sub} items={items} data={data} token={token} onError={setSaveError} onSuccess={(message) => { setSaveSuccess(message); setTimeout(() => setSaveSuccess(null), 3000); }} />

            {addingItem && <ItemForm initial={emptyItem()} token={token} categoryId={cat.id} subcategoryId={sub.id} onSave={(item) => saveItem(item, null)} onCancel={() => setAddingItem(false)} />}
            {editedItem && <ItemForm key={editingId} initial={editedItem} token={token} categoryId={cat.id} subcategoryId={sub.id} onSave={(updated) => saveItem(updated, editedItem.id ?? null)} onCancel={() => setEditingId(null)} />}

            {guideSettings && editingGuide && <AdminDialog size={editingGuide === "length" ? "lg" : "xl"} title={editingGuide === "length" ? "Length guide" : "Size guide"} description={editingGuide === "length" ? "Customers tap a length on this figure to see where it falls." : "Add a photo for each size. All styles share these."} busy={savingGuides || uploadingGuide !== null} onClose={() => void cancelGuideEditor()} bodyClassName="space-y-4" footer={<>
                <AdminButton disabled={savingGuides || uploadingGuide !== null} onClick={() => void cancelGuideEditor()}>Cancel</AdminButton>
                <AdminButton variant="primary" loading={savingGuides} disabled={!guidesDirty || uploadingGuide !== null} onClick={() => void saveGuideSettings(guideSettings, true)}>Save changes</AdminButton>
            </>}>
                {saveError && <AdminAlert tone="error">{saveError}</AdminAlert>}
                {editingGuide === "length" ? <div className="grid gap-5 sm:grid-cols-2">
                    <div className="flex h-96 rounded-md bg-subtle p-3"><LengthFigure /></div>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-4"><div><h3 className="font-medium">Add a note for this style</h3><p className="text-soft">Shown when customers open the guide.</p></div><AdminSwitch label="Show a note for this style" checked={lengthGuideNoteEnabled} onChange={value => { setLengthGuideNoteEnabled(value); setGuidesDirty(true); }} /></div>
                        {lengthGuideNoteEnabled && <AdminField label="Note" required hint={`Starts with “NB:” on your website. ${lengthGuideNote.length}/500`}><textarea value={lengthGuideNote} maxLength={500} rows={4} onChange={event => { setLengthGuideNote(event.target.value); setGuidesDirty(true); }} className="admin-input" /></AdminField>}
                    </div>
                </div> : <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{[...guideSettings.sizes].sort((a, b) => a.displayOrder - b.displayOrder).map(size => <div key={size.guideKey} className="space-y-2">
                    <p className="font-medium">{size.displayName}</p>
                    {size.imageUrl && <AdminPhoto src={toProxyUrl(size.imageUrl)} alt={`${size.displayName} guide`} className="aspect-square h-auto w-full" onRemove={() => updateGuides(current => ({ ...current, sizes: current.sizes.map(entry => entry.guideKey === size.guideKey ? { ...entry, imageUrl: null } : entry) }))} />}
                    <AdminAddPhoto label={size.imageUrl ? "Replace photo" : "Add photo"} busy={uploadingGuide === size.guideKey} disabled={uploadingGuide !== null} className={size.imageUrl ? "h-12 w-full !flex-row" : "aspect-square h-auto w-full"} onFiles={files => void uploadGuideImage(files[0], size.guideKey)} />
                </div>)}</div>}
            </AdminDialog>}

            <ServicesSaveBar
                visible={dirty}
                saving={saving}
                disabled={!name.trim()}
                onSave={() => void save()}
                onDiscard={() => {
                    setName(savedName);
                    setSaveError(null);
                    setDirty(false);
                }}
            />
        </AdminPage>
    );
}
