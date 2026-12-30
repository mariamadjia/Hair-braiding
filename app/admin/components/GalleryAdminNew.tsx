"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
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
import { SortableList } from "@/components/sortable/SortableList";
import { AdminButton, AdminEmptyState, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, notify } from "@/components/admin/AdminUI";
import { galleryDarkButton, GalleryHandle } from "./gallery-ui";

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
    const [images, setImages] = useState<GalleryImage[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingCategory, setEditingCategory] = useState<number | null>(null);
    const [cardImageIndexes, setCardImageIndexes] = useState<{ [key: number]: number }>({});
    const [isFlipping, setIsFlipping] = useState<{ [key: number]: boolean }>({});
    const [flippingModalOpen, setFlippingModalOpen] = useState(false);
    const [selectedCategoryForFlipping, setSelectedCategoryForFlipping] = useState<Category | null>(null);
    const [selectedCategoryImages, setSelectedCategoryImages] = useState<GalleryImage[]>([]);
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
    const [loadError, setLoadError] = useState("");
    const orderBeforeDrag = useRef<Category[]>([]);
    const rotationTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            setLoadError("");

            const [imagesData, categoriesData] = await Promise.all([
                galleryApi.getAllImages(),
                fetchCategoryDisplayPhotos(),
            ]);

            setImages(imagesData);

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
            setLoadError("The gallery could not be loaded. Nothing has been deleted.");
        } finally {
            setLoading(false);
        }
    };

    const getCategoryImages = (categoryId: number) => {
        return images.filter(img => img.categoryId === categoryId);
    };

    const handleDeleteImage = async (imageId: number) => {
        if (!confirm("Are you sure you want to delete this image?")) return;
        
        try {
            await galleryApi.deleteImage(imageId);
            setImages(images.filter(img => img.id !== imageId));
        } catch (error) {
            console.error("Delete failed:", error);
            alert("Failed to delete image");
        }
    };

    const handleEditCategory = (categoryId: number) => {
        setEditingCategory(editingCategory === categoryId ? null : categoryId);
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
            notify("Saved");
        } catch (error) {
            console.error("Failed to save flipping images:", error);
            throw error;
        }
    };

    const handleDragStart = (index: number) => {
        orderBeforeDrag.current = [...categories];
        setDraggedIndex(index);
    };

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === index) return;

        const newCategories = [...categories];
        const draggedItem = newCategories[draggedIndex];
        newCategories.splice(draggedIndex, 1);
        newCategories.splice(index, 0, draggedItem);
        
        setCategories(newCategories);
        setDraggedIndex(index);
    };

    const handleDragEnd = async () => {
        if (draggedIndex === null) return;

        setDraggedIndex(null);

        try {
            await saveCategoryOrder(categories);
            notify("Order saved.");
        } catch (error) {
            console.error('Failed to update order:', error);
            setCategories(orderBeforeDrag.current);
            notify("The order could not be saved, so the old order is back.", "error");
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
            notify("The order could not be saved, so the old order is back.", "error");
        }
    };

    const moveCategory = async (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= categories.length) return;
        const previous = [...categories];
        const next = [...categories];
        [next[index], next[target]] = [next[target], next[index]];
        setCategories(next);
        try {
            await saveCategoryOrder(next);
            notify(`${next[target].name} moved ${direction < 0 ? 'up' : 'down'}.`);
        } catch {
            setCategories(previous);
            notify("The order could not be saved, so the old order is back.", "error");
        }
    };

    // Auto-rotate images for category cards (same as public gallery)
    useEffect(() => {
        if (reduceMotion) return;
        const interval = setInterval(() => {
            categories.forEach((category) => {
                const key = category.id;
                // Only rotate if category has multiple images
                if (category.images && category.images.length > 1) {
                    setIsFlipping(prev => ({ ...prev, [key]: true }));
                    
                    const changeTimer = setTimeout(() => {
                        setCardImageIndexes(prev => {
                            const currentIndex = Math.min(prev[key] || 0, category.images!.length - 1);
                            const newIndex = currentIndex === category.images!.length - 1 ? 0 : currentIndex + 1;
                            return { ...prev, [key]: newIndex };
                        });
                        
                        const finishTimer = setTimeout(() => {
                            setIsFlipping(prev => ({ ...prev, [key]: false }));
                        }, 300);
                        rotationTimers.current.push(finishTimer);
                    }, 300);
                    rotationTimers.current.push(changeTimer);
                }
            });
        }, 3000); // Flip every 3 seconds

        return () => {
            clearInterval(interval);
            rotationTimers.current.forEach(clearTimeout);
            rotationTimers.current = [];
        };
    }, [categories, reduceMotion]);

    // Reloading after a save keeps the page and its open window in place.
    if (loading && categories.length === 0) return <AdminLoading label="Loading gallery…" />;

    return (
        <>
            <AdminPage>
                <AdminPageHeader title="Gallery" description={`${categories.length} ${categories.length === 1 ? "category" : "categories"}, in the order customers see them.`} />
                {loadError && <AdminLoadError onRetry={() => void loadData()}>{loadError}</AdminLoadError>}
                <SortableList items={categories} getId={category => category.id} getLabel={category => category.name} onReorder={reorderCategories} strategy="grid" ariaLabel="Gallery category order" className="grid grid-cols-2 gap-x-3 gap-y-7 md:gap-x-7 md:gap-y-9 xl:grid-cols-3" itemClassName={(_, __, dragging) => `group relative flex min-w-0 flex-col ${dragging ? "opacity-60" : ""}`}>
                    {(category) => {
                        // Get current rotating image
                        const photoCount = category.images?.length ?? 0;
                        const cardImageIndex = Math.min(cardImageIndexes[category.id] || 0, Math.max(0, (photoCount || 1) - 1));
                        const currentImage = photoCount > 0 ? category.images![cardImageIndex] : category.image;
                        const openStyles = () => router.push(`/admin/gallery/${category.slug}`);

                        return (<>
                            <GalleryHandle className="absolute right-3 top-3 z-10 md:right-6 md:top-6" />

                            {/* Framed like the public gallery */}
                            <button type="button" aria-label={`Open ${category.name} styles`} onClick={openStyles} className="block w-full border-2 border-black bg-surface p-1.5 transition-colors hover:border-neutral-600 md:p-3.5 dark:border-neutral-600 dark:hover:border-neutral-400">
                                <span className="block aspect-[4/5] overflow-hidden bg-fill" style={{ perspective: '1000px' }}>
                                    <span
                                        className="block size-full transition-transform duration-600"
                                        style={{
                                            transformStyle: 'preserve-3d',
                                            transform: isFlipping[category.id] ? 'rotateY(90deg)' : 'rotateY(0deg)',
                                        }}
                                    >
                                        {currentImage ? (
                                            <img
                                                src={currentImage}
                                                alt=""
                                                loading="lazy"
                                                decoding="async"
                                                className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                style={{ backfaceVisibility: 'hidden' }}
                                            />
                                        ) : (
                                            <span className="grid size-full place-items-center text-soft">No photos</span>
                                        )}
                                    </span>
                                </span>
                            </button>

                            <h2 className="mt-3 text-center text-xs font-bold uppercase tracking-[0.08em] [overflow-wrap:anywhere] md:text-sm md:tracking-[0.2em]">{category.name}</h2>
                            <p className={`mb-3 mt-0.5 text-center ${photoCount < 2 ? "font-medium text-warning" : "text-soft"}`}>{photoCount < 2 ? "Needs 2 rotating photos" : `${photoCount} rotating photos`}</p>
                            <div className="mt-auto grid gap-2">
                                <AdminButton type="button" onMouseEnter={() => router.prefetch(`/admin/gallery/${category.slug}`)} onClick={openStyles} className={galleryDarkButton}>Open styles</AdminButton>
                                <AdminButton type="button" aria-label={`Edit rotating photos for ${category.name}`} onClick={() => void handleOpenFlippingModal(category)} className="px-1">Edit rotating photos</AdminButton>
                            </div>
                        </>);
                    }}
                </SortableList>
                {!loadError && categories.length === 0 && (
                    <AdminEmptyState title="No gallery categories yet" description="Add a category in Services first, then come back to choose its photos." />
                )}
            </AdminPage>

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
        </>
    );
}

function X({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
    );
}
