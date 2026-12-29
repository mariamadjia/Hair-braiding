"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Images } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { galleryApi, GalleryImage } from '@/lib/api/gallery';
import { API_BASE_URL } from '@/lib/config/api';
import { FlippingImagesModal } from "./FlippingImagesModal";
import { toProxyUrl } from '@/lib/utils/image';
import {
  fetchCategoryDisplayPhotos,
  getDisplayImages,
  saveCategoryFlippingImages,
} from "@/lib/api/categoryDisplayPhotos";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { AdminCard, AdminEmptyState, AdminIconButton, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, notify } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";

interface Category {
    id: number;
    name: string;
    slug: string;
    image?: string;
    summary?: string;
    images?: string[]; // Browser-ready card images (proxy URLs)
    rawImages?: string[]; // Original URLs for saving back to backend
    fallbackImages?: string[]; // Existing subcategory cover photos
    flippingImages?: string[];
    displayOrder?: number;
}

export function GalleryAdminNew() {
    const router = useRouter();
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [cardImageIndexes, setCardImageIndexes] = useState<{ [key: number]: number }>({});
    const [flippingModalOpen, setFlippingModalOpen] = useState(false);
    const [selectedCategoryForFlipping, setSelectedCategoryForFlipping] = useState<Category | null>(null);
    const [selectedCategoryImages, setSelectedCategoryImages] = useState<GalleryImage[]>([]);
    const [loadError, setLoadError] = useState("");
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            setLoadError("");

            const categoriesData = await fetchCategoryDisplayPhotos();

            const transformedCategories = categoriesData
                .map((cat: any) => {
                    const displayImages = getDisplayImages(cat);

                    return {
                        ...cat,

                        // Keep original paths for saving to the backend later.
                        rawImages: cat.flippingImages || [],

                        // Browser-ready image URLs for the cards.
                        images: displayImages,

                        image: displayImages[0] || toProxyUrl(cat.image),
                    };
                })
                .sort((a: any, b: any) => {
                    if (a.displayOrder === null && b.displayOrder === null) {
                        return a.id - b.id;
                    }

                    if (a.displayOrder === null) return 1;
                    if (b.displayOrder === null) return -1;

                    return a.displayOrder - b.displayOrder;
                });

            setCategories(transformedCategories);
        } catch (error) {
            console.error("Failed to load Admin Gallery:", error);
            setCategories([]);
            setLoadError("The gallery could not be loaded. Your photos are safe.");
        } finally {
            setLoading(false);
        }
    };

    const handleOpenFlippingModal = async (category: Category) => {
        setSelectedCategoryForFlipping(category);
        setSelectedCategoryImages([]);
        setFlippingModalOpen(true);

        try {
            const categoryImages = await galleryApi.getImagesByCategory(category.id);
            setSelectedCategoryImages(categoryImages);
        } catch (error) {
            console.error("Failed to load category Gallery images:", error);
        }
    };

    const handleSaveFlippingImages = async (imageUrls: string[]) => {
        if (!selectedCategoryForFlipping) return;

        try {
            await saveCategoryFlippingImages(
                selectedCategoryForFlipping.id,
                imageUrls
            );

            await loadData();

            setFlippingModalOpen(false);
            setSelectedCategoryForFlipping(null);
        } catch (error) {
            console.error("Failed to save flipping images:", error);
            throw error;
        }
    };

    const saveCategoryOrder = async (orderedCategories: Category[]) => {
        const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
        const response = await fetch(`${API_BASE_URL}/api/categories/reorder`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            credentials: 'include',
            body: JSON.stringify(orderedCategories.map((category) => category.id)),
        });
        if (!response.ok) throw new Error(`Failed to update display order: ${response.status}`);
    };

    const reorderCategories = async (next: Category[]) => {
        const previous = categories;
        setCategories(next);
        try {
            await saveCategoryOrder(next);
            notify("Order saved.");
        } catch (error) {
            console.error("Failed to update order:", error);
            setCategories(previous);
            notify("The new order could not be saved, so the old order is back.", "error");
        }
    };

    // Show each category's rotating photos, as the public gallery does.
    useEffect(() => {
        if (reduceMotion) return;
        const interval = setInterval(() => setCardImageIndexes(previous => Object.fromEntries(categories.map(({ id, images = [] }) => [id, images.length > 1 ? ((previous[id] || 0) + 1) % images.length : 0]))), 3000);
        return () => clearInterval(interval);
    }, [categories, reduceMotion]);

    if (loading) return <AdminLoading label="Loading gallery…" />;

    return (
        <AdminPage>
            <AdminPageHeader title="Gallery" description="The photos and order of categories in your public gallery." />
            {loadError ? <AdminLoadError onRetry={() => void loadData()}>{loadError}</AdminLoadError> : categories.length === 0 ? (
                <AdminCard><AdminEmptyState icon={<Images />} title="No categories yet" description="Add a category in Services, then choose its photos here." /></AdminCard>
            ) : (
                <SortableList items={categories} getId={category => category.id} getLabel={category => category.name} onReorder={reorderCategories} strategy="grid" ariaLabel="Gallery category order" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" itemClassName="admin-card relative overflow-hidden">
                    {(category) => {
                        const photos = category.images ?? [];
                        const photo = photos[Math.min(cardImageIndexes[category.id] || 0, Math.max(0, photos.length - 1))] ?? category.image;
                        const open = () => router.push(`/admin/gallery/${category.slug}`);
                        return <>
                            <SortableHandle className="absolute left-2 top-2 z-10 flex size-9 items-center justify-center rounded-md bg-surface" />
                            <button type="button" onClick={open} onMouseEnter={() => router.prefetch(`/admin/gallery/${category.slug}`)} aria-label={`Open ${category.name}`} className="block aspect-[4/5] w-full bg-fill">
                                {photo ? <img src={photo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <span className="text-soft">No photos yet</span>}
                            </button>
                            <div className="flex items-center gap-2 p-3">
                                <div className="min-w-0 flex-1"><h2 className="truncate font-medium" title={category.name}>{category.name}</h2><p className="text-soft">{plural(photos.length, "photo")}</p></div>
                                <AdminIconButton label={`Choose rotating photos for ${category.name}`} onClick={() => void handleOpenFlippingModal(category)}><Images /></AdminIconButton>
                            </div>
                        </>;
                    }}
                </SortableList>
            )}

            {/* Flipping Images Modal */}
            {flippingModalOpen && selectedCategoryForFlipping && (
                <FlippingImagesModal
                    category={{
                        id: selectedCategoryForFlipping.id,
                        name: selectedCategoryForFlipping.name,
                        images:
                            selectedCategoryForFlipping.rawImages &&
                            selectedCategoryForFlipping.rawImages.length > 0
                                ? selectedCategoryForFlipping.rawImages
                                : (selectedCategoryForFlipping.fallbackImages ?? []).slice(0, 5),
                    }}
                    allCategoryImages={selectedCategoryImages}
                    fallbackImageUrls={selectedCategoryForFlipping.fallbackImages ?? []}
                    onClose={() => {
                        setFlippingModalOpen(false);
                        setSelectedCategoryForFlipping(null);
                        setSelectedCategoryImages([]);
                    }}
                    onSave={handleSaveFlippingImages}
                />
            )}
        </AdminPage>
    );
}
