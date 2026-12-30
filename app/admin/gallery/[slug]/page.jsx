"use client";

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { API_BASE_URL } from "@/lib/config/api";
import { EditSubcategoryModal } from '../../components/EditSubcategoryModal';
import { CreateSubcategoryModal } from '../../components/CreateSubcategoryModal';
import { galleryDarkButton, GalleryHandle } from '../../components/gallery-ui';
import { SortableList } from '@/components/sortable/SortableList';
import { AdminButton, AdminEmptyState, AdminLoadError, AdminLoading, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader, confirmAction, notify } from '@/components/admin/AdminUI';

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
const ORDER_FAILED = 'The order could not be saved, so the old order is back.';

export default function AdminCategoryDetailPage() {
    const params = useParams();
    const router = useRouter();
    const [category, setCategory] = useState(null);
    const [subcategories, setSubcategories] = useState([]);
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingSubcategory, setEditingSubcategory] = useState(null);
    const [isCreatingNew, setIsCreatingNew] = useState(false);
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        loadCategoryData();
    }, [params.slug]);

    const loadCategoryImagesInBackground = async (categoryId) => {
        try {
            const response = await fetch(
                `${API_BASE_URL}/api/gallery/category/${categoryId}`
            );

            if (!response.ok) {
                throw new Error("Failed to load category gallery images");
            }

            const categoryImages = await response.json();

            setImages(categoryImages);

            setSubcategories((currentSubcategories) =>
                currentSubcategories.map((subcategory) => {
                    const subcategoryImages = categoryImages
                        .filter((image) => image.subcategoryId === subcategory.id)
                        .sort(
                            (a, b) =>
                                (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                        );

                    return {
                        ...subcategory,
                        images: subcategoryImages,
                    };
                })
            );
        } catch (error) {
            console.error("Failed to load category gallery images:", error);
        }
    };

    const loadCategoryData = async () => {
        try {
            setLoading(true);
            setLoadError("");

            const categoryResponse = await fetch(
                `${API_BASE_URL}/api/categories/slug/${params.slug}`
            );

            if (!categoryResponse.ok) {
                throw new Error("Failed to load category");
            }

            const categoryData = await categoryResponse.json();

            const initialSubcategories = (categoryData.subcategories || [])
                .map((subcategory) => ({
                    id: subcategory.id,
                    name: subcategory.name,
                    slug: subcategory.slug,
                    image: subcategory.image || "",
                    displayOrder: subcategory.displayOrder ?? 0,

                    // Render immediately using subcategory.image.
                    // GalleryImage records load afterward in the background.
                    images: [],
                }))
                .sort(
                    (a, b) =>
                        (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                );

            setCategory(categoryData);
            setSubcategories(initialSubcategories);

            // Start this request but do not make the whole page wait for it.
            void loadCategoryImagesInBackground(categoryData.id);
        } catch (error) {
            console.error("Failed to load category:", error);
            setLoadError("This category could not be loaded.");
        } finally {
            setLoading(false);
        }
    };

    const handleEditSubcategory = (subcategory) => {
        setEditingSubcategory({
            ...subcategory,
            images: subcategory.images ?? [],
        });
    };

    const handleDeleteSubcategory = async (subcategory) => {
        const photos = subcategory.images?.length || 0;
        const agreed = await confirmAction({
            title: `Delete ${subcategory.name}?`,
            description: `This also deletes ${photos ? `its ${count(photos, 'photo')}` : 'all of its photos'}. It can't be undone.`,
            confirmLabel: 'Delete style',
            cancelLabel: 'Keep it',
            danger: true,
        });
        if (!agreed) return;
        try {
            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/subcategories/${subcategory.id}`, {
                method: 'DELETE',
                headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            });
            if (!response.ok) throw new Error('Failed to delete subcategory');
            await loadCategoryData();
            notify('Style deleted');
        } catch (error) {
            console.error('Failed to delete subcategory:', error);
            notify('The style could not be deleted. Try again.', 'error');
        }
    };

    const getAuthToken = () => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
        }
        return null;
    };

    const handleCreateSubcategory = async (name) => {
        try {
            const token = getAuthToken();
            
            // Create subcategory
            const response = await fetch(`${API_BASE_URL}/api/subcategories`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    name,
                    categoryId: category.id
                }),
            });

            if (!response.ok) {
                throw new Error('Failed to create subcategory');
            }

            const created = await response.json().catch(() => null);

            // Reload data
            await loadCategoryData();
            setIsCreatingNew(false);
            notify('Style added. Now add its photos.');
            if (created?.id) {
                handleEditSubcategory({ id: created.id, name: created.name || name, image: created.image || '', images: [] });
            }
        } catch (error) {
            console.error('Failed to create subcategory:', error);
            throw error;
        }
    };

    const reorderSubcategories = async (next, message = 'Order saved.') => {
        const previous = subcategories;
        setSubcategories(next);
        try {
            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/subcategories/reorder`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify(next.map((subcategory) => subcategory.id)),
            });
            if (!response.ok) throw new Error("Failed to save subcategory order");
            notify(message);
        } catch (error) {
            console.error('Failed to update order:', error);
            setSubcategories(previous);
            notify(ORDER_FAILED, 'error');
        }
    };

    const moveSubcategory = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= subcategories.length) return;
        const next = [...subcategories];
        [next[index], next[target]] = [next[target], next[index]];
        void reorderSubcategories(next, `${next[target].name} moved ${direction < 0 ? "earlier" : "later"}.`);
    };

    const handleSaveSubcategory = async (
        name,
        imageIds,
        deletedImageIds
    ) => {
        if (!editingSubcategory) return;

        const token = getAuthToken();

        const authHeaders = token
            ? { Authorization: `Bearer ${token}` }
            : {};

        const jsonHeaders = {
            "Content-Type": "application/json",
            ...authHeaders,
        };

        try {
            const requests = [];

            if (name.trim() !== editingSubcategory.name.trim()) {
                requests.push(
                    fetch(
                        `${API_BASE_URL}/api/subcategories/${editingSubcategory.id}`,
                        {
                            method: "PUT",
                            headers: jsonHeaders,
                            body: JSON.stringify({ name: name.trim() }),
                        }
                    ).then((response) => {
                        if (!response.ok) {
                            throw new Error("The name could not be saved. Try again.");
                        }
                    })
                );
            }

            for (const imageId of deletedImageIds) {
                requests.push(
                    fetch(`${API_BASE_URL}/api/gallery/${imageId}`, {
                        method: "DELETE",
                        headers: authHeaders,
                    }).then((response) => {
                        if (!response.ok) {
                            throw new Error("A photo could not be deleted. Try again.");
                        }
                    })
                );
            }

            if (imageIds.length > 0) {
                requests.push(
                    fetch(`${API_BASE_URL}/api/gallery/reorder`, {
                        method: "POST",
                        headers: jsonHeaders,
                        body: JSON.stringify(imageIds),
                    }).then((response) => {
                        if (!response.ok) {
                            throw new Error("The photo order could not be saved. Try again.");
                        }
                    })
                );
            }

            await Promise.all(requests);

            const deletedIds = new Set(deletedImageIds);

            const reorderedImages = imageIds
                .map((imageId, index) => {
                    const image = images.find((item) => item.id === imageId);

                    return image
                        ? { ...image, displayOrder: index }
                        : null;
                })
                .filter(Boolean);

            setImages((currentImages) =>
                currentImages
                    .filter((image) => !deletedIds.has(image.id))
                    .map((image) => {
                        const reordered = reorderedImages.find(
                            (item) => item.id === image.id
                        );

                        return reordered ?? image;
                    })
            );

            setSubcategories((currentSubcategories) =>
                currentSubcategories.map((subcategory) => {
                    if (subcategory.id !== editingSubcategory.id) {
                        return subcategory;
                    }

                    return {
                        ...subcategory,
                        name: name.trim(),
                        images: reorderedImages,
                    };
                })
            );

            setEditingSubcategory(null);
            notify('Saved');

            // Photos uploaded in the window are not in this page's list yet.
            void loadCategoryImagesInBackground(category.id);
        } catch (error) {
            console.error("Failed to save subcategory:", error);
            throw error;
        }
    };

    // Later reloads keep the page and any open window in place.
    if (loading && !category) return <AdminLoading label="Loading styles…" />;

    if (!category) {
        return <AdminPage><AdminLoadError onRetry={() => void loadCategoryData()}>{loadError || "Category not found."}</AdminLoadError></AdminPage>;
    }

    return (
        <>
            <AdminPage>
                <AdminPageHeader
                    back={{ label: 'Back to Gallery', onClick: () => router.push('/admin?section=gallery') }}
                    title={category.name}
                    description={`${count(subcategories.length, 'style')}, ${count(images.length, 'uploaded photo')}`}
                    actions={<AdminButton type="button" onClick={() => setIsCreatingNew(true)} className={`${galleryDarkButton} max-sm:w-full`}><Plus aria-hidden="true" />Add style</AdminButton>}
                />
                {loadError && <AdminLoadError onRetry={() => void loadCategoryData()}>{loadError}</AdminLoadError>}

                {subcategories.length === 0 && <AdminEmptyState title="No styles yet" description="Add a style, then add its photos." />}
                <SortableList items={subcategories} getId={(subcategory) => subcategory.id} getLabel={(subcategory) => subcategory.name} onReorder={(next) => reorderSubcategories(next)} strategy="grid" ariaLabel="Style order" className="grid grid-cols-2 gap-x-3 gap-y-7 md:gap-x-7 md:gap-y-9 xl:grid-cols-3" itemClassName={(_, __, dragging) => `relative flex min-w-0 flex-col ${dragging ? 'opacity-60' : ''}`}>
                    {(subcategory, index) => {
                        const cardImageUrl = subcategory.images?.[0]?.imageUrl || subcategory.image || "";
                        const photoCount = subcategory.images?.length || (subcategory.image ? 1 : 0);

                        return (<>
                            <div className="absolute right-3 top-3 z-10 flex gap-1.5 has-[[aria-expanded=true]]:z-30 md:right-6 md:top-6">
                                <GalleryHandle />
                                <div className="[&>div>button]:size-10 [&>div>button]:rounded-full [&>div>button]:border-0 [&>div>button]:bg-white [&>div>button]:text-neutral-800 [&>div>button]:shadow-md">
                                    <AdminMenu label={`More actions for ${subcategory.name}`}>
                                        <AdminMenuItem disabled={index === 0} onClick={() => moveSubcategory(index, -1)}><ArrowUp aria-hidden="true" />Move earlier</AdminMenuItem>
                                        <AdminMenuItem disabled={index === subcategories.length - 1} onClick={() => moveSubcategory(index, 1)}><ArrowDown aria-hidden="true" />Move later</AdminMenuItem>
                                        <AdminMenuItem danger onClick={() => void handleDeleteSubcategory(subcategory)}><Trash2 aria-hidden="true" />Delete style</AdminMenuItem>
                                    </AdminMenu>
                                </div>
                            </div>

                            <button type="button" aria-label={`Manage ${subcategory.name} photos`} onClick={() => handleEditSubcategory(subcategory)} className="block w-full border-2 border-black bg-surface p-1.5 transition-colors hover:border-neutral-600 md:p-3.5 dark:border-neutral-600 dark:hover:border-neutral-400">
                                <span className="block aspect-[4/5] overflow-hidden bg-fill">
                                    {cardImageUrl
                                        ? <img src={cardImageUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                                        : <span className="grid size-full place-items-center text-soft">No photos yet</span>}
                                </span>
                            </button>

                            <h2 className="mt-3 text-center text-xs font-bold uppercase tracking-[0.08em] [overflow-wrap:anywhere] md:text-sm md:tracking-[0.2em]">{subcategory.name}</h2>
                            <p className={`mb-3 mt-0.5 text-center ${photoCount ? 'text-soft' : 'font-medium text-warning'}`}>{photoCount ? count(photoCount, 'photo') : 'Needs a photo'}</p>
                            <AdminButton type="button" onClick={() => handleEditSubcategory(subcategory)} className={`${galleryDarkButton} mt-auto`}>Manage photos</AdminButton>
                        </>);
                    }}
                </SortableList>
            </AdminPage>

            {/* Edit Subcategory Modal */}
            {editingSubcategory && (
                <EditSubcategoryModal
                    subcategory={editingSubcategory}
                    categoryId={category.id}
                    onClose={() => setEditingSubcategory(null)}
                    onSave={handleSaveSubcategory}
                    onUploaded={() => void loadCategoryImagesInBackground(category.id)}
                />
            )}

            {/* Create Subcategory Modal */}
            {isCreatingNew && (
                <CreateSubcategoryModal
                    onClose={() => setIsCreatingNew(false)}
                    onCreate={handleCreateSubcategory}
                />
            )}
        </>
    );
}
