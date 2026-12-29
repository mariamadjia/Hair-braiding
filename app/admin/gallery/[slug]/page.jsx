"use client";

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Images, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminButton, AdminCard, AdminEmptyState, AdminLoadError, AdminLoading, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader, confirmAction, notify } from "@/components/admin/AdminUI";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { plural } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import { EditSubcategoryModal } from '../../components/EditSubcategoryModal';
import { CreateSubcategoryModal } from '../../components/CreateSubcategoryModal';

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
        if (!(await confirmAction({ title: `Delete “${subcategory.name}”?`, description: "Its photos are deleted too. This can’t be undone.", confirmLabel: "Delete style", danger: true }))) return;
        try {
            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/subcategories/${subcategory.id}`, {
                method: 'DELETE',
                headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            });
            if (!response.ok) throw new Error('Failed to delete subcategory');
            await loadCategoryData();
            notify(`“${subcategory.name}” deleted.`);
        } catch (error) {
            console.error('Failed to delete subcategory:', error);
            notify(`“${subcategory.name}” could not be deleted. Try again.`, 'error');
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

            // Reload data
            await loadCategoryData();
            setIsCreatingNew(false);
        } catch (error) {
            console.error('Failed to create subcategory:', error);
            throw error;
        }
    };

    const reorderSubcategories = async (next) => {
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
            notify("Order saved.");
        } catch (error) {
            console.error('Failed to update order:', error);
            setSubcategories(previous);
            notify("The new order could not be saved, so the old order is back.", "error");
        }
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
        } catch (error) {
            console.error("Failed to save subcategory:", error);
            throw error;
        }
    };

    const back = { label: "Gallery", onClick: () => router.push('/admin?section=gallery') };

    if (loading) return <AdminLoading label="Loading category…" />;
    if (!category) return <AdminPage><AdminPageHeader back={back} title="Gallery" /><AdminLoadError onRetry={() => void loadCategoryData()}>{loadError || "This category could not be found."}</AdminLoadError></AdminPage>;

    return (
        <AdminPage>
            <AdminPageHeader back={back} title={category.name} description={`${plural(subcategories.length, "style")}, ${plural(images.length, "photo")}`} actions={<AdminButton variant="primary" onClick={() => setIsCreatingNew(true)}><Plus />New style</AdminButton>} />
            {subcategories.length === 0 ? (
                <AdminCard><AdminEmptyState icon={<Images />} title="No styles yet" description="Add a style, then add its photos." /></AdminCard>
            ) : (
                <SortableList items={subcategories} getId={(subcategory) => subcategory.id} getLabel={(subcategory) => subcategory.name} onReorder={reorderSubcategories} strategy="grid" ariaLabel={`${category.name} style order`} className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" itemClassName="admin-card relative">
                    {(subcategory) => {
                        const photo = subcategory.images?.[0]?.imageUrl || subcategory.image;
                        const count = subcategory.images?.length || (subcategory.image ? 1 : 0);
                        return <>
                            <SortableHandle className="absolute left-2 top-2 z-10 flex size-9 items-center justify-center rounded-md bg-surface" />
                            <button type="button" onClick={() => handleEditSubcategory(subcategory)} aria-label={`Edit photos of ${subcategory.name}`} className="block aspect-[4/5] w-full overflow-hidden rounded-t-lg bg-fill">
                                {photo ? <img src={photo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <span className="text-soft">No photos yet</span>}
                            </button>
                            <div className="flex items-center gap-2 p-3">
                                <div className="min-w-0 flex-1"><h2 className="truncate font-medium" title={subcategory.name}>{subcategory.name}</h2><p className="text-soft">{plural(count, "photo")}</p></div>
                                <AdminMenu label={`More actions for ${subcategory.name}`}>
                                    <AdminMenuItem onClick={() => handleEditSubcategory(subcategory)}><Pencil />Edit name and photos</AdminMenuItem>
                                    <AdminMenuItem danger onClick={() => void handleDeleteSubcategory(subcategory)}><Trash2 />Delete style</AdminMenuItem>
                                </AdminMenu>
                            </div>
                        </>;
                    }}
                </SortableList>
            )}
            {editingSubcategory && <EditSubcategoryModal subcategory={editingSubcategory} categoryId={category.id} onClose={() => setEditingSubcategory(null)} onSave={handleSaveSubcategory} />}
            {isCreatingNew && <CreateSubcategoryModal onClose={() => setIsCreatingNew(false)} onCreate={handleCreateSubcategory} />}
        </AdminPage>
    );
}
