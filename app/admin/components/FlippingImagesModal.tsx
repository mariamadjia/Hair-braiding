"use client";

import { useState } from "react";
import { AdminAlert, AdminButton, AdminDialog, AdminPhoto, confirmDiscard } from "@/components/admin/AdminUI";
import { GalleryImage } from "@/lib/api/gallery";
import { toProxyUrl } from "@/lib/utils/image";
import { ImageUploader } from "./ImageUploader";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";

interface FlippingImagesModalProps {
    category: {
        id: number;
        name: string;
        images?: string[];
    };
    allCategoryImages: GalleryImage[];
    fallbackImageUrls?: string[];
    onClose: () => void;
    onSave: (imageUrls: string[]) => Promise<void>;
}

export function FlippingImagesModal({
  category,
  allCategoryImages,
  fallbackImageUrls = [],
  onClose,
  onSave,
}: FlippingImagesModalProps) {
    const [selectedImages, setSelectedImages] = useState<string[]>(category.images || []);
    const [saving, setSaving] = useState(false);
    const [uploadedImageUrls, setUploadedImageUrls] = useState<string[]>([]);
    const [message, setMessage] = useState("");
    const [dirty, setDirty] = useState(false);

    const MIN_IMAGES = 2;
    const MAX_IMAGES = 5;


    const handleRemove = (index: number) => {
        if (selectedImages.length <= MIN_IMAGES) {
            setMessage(`Keep at least ${MIN_IMAGES} photos so they can rotate.`);
            return;
        }
        const newImages = selectedImages.filter((_, i) => i !== index);
        setSelectedImages(newImages);
        setDirty(true);
        setMessage("");
    };

    const handleAddImage = (imageUrl: string) => {
        if (selectedImages.length >= MAX_IMAGES) {
            setMessage(`You can choose ${MAX_IMAGES} photos at most.`);
            return;
        }

        if (selectedImages.includes(imageUrl)) {
            setMessage("This photo is already chosen.");
            return;
        }

        setSelectedImages([...selectedImages, imageUrl]);
        setDirty(true);
        setMessage("");
    };

    const handleSave = async () => {
        if (selectedImages.length < MIN_IMAGES) {
            setMessage(`Choose at least ${MIN_IMAGES} photos.`);
            return;
        }
        setSaving(true);
        try {
            await onSave(selectedImages);
        } catch {
            setMessage("The photos could not be saved. Try again.");
        } finally {
            setSaving(false);
        }
    };

    const allSelectableImageUrls = Array.from(
        new Set([
            ...fallbackImageUrls,
            ...allCategoryImages.map((image) => image.imageUrl),
            ...uploadedImageUrls,
        ])
    );

    const availableImages = allSelectableImageUrls.filter(
        (imageUrl) => !selectedImages.includes(imageUrl)
    );

    const close = async () => { if (!dirty || await confirmDiscard("these photos")) onClose(); };
    const full = selectedImages.length >= MAX_IMAGES;

    return (
        <AdminDialog size="lg" title={`Rotating photos for ${category.name}`} description={`Choose ${MIN_IMAGES} to ${MAX_IMAGES}. They take turns on the category’s card.`} busy={saving} onClose={() => void close()} bodyClassName="space-y-6" footer={<>
            <AdminButton onClick={() => void close()} disabled={saving}>Cancel</AdminButton>
            <AdminButton variant="primary" onClick={() => void handleSave()} loading={saving} disabled={!dirty || selectedImages.length < MIN_IMAGES}>Save changes</AdminButton>
        </>}>
            {message && <AdminAlert tone="warning" onDismiss={() => setMessage("")}>{message}</AdminAlert>}
            <section>
                <h3 className="admin-subtitle">Chosen photos, {selectedImages.length} of {MAX_IMAGES}</h3>
                {selectedImages.length > 1 && <p className="admin-helper mb-3 !mt-0">Drag to change the order.</p>}
                {selectedImages.length === 0 ? <p className="text-soft">None yet. Choose from the photos below.</p> : (
                    <SortableList items={selectedImages} getId={imageUrl => imageUrl} getLabel={() => "Photo"} onReorder={next => { setSelectedImages(next); setDirty(true); }} strategy="grid" ariaLabel="Rotating photo order" className="grid grid-cols-3 gap-3 sm:grid-cols-5" itemClassName="relative">
                        {(imageUrl, index) => <>
                            <AdminPhoto src={toProxyUrl(imageUrl)} alt={`photo ${index + 1}`} className="aspect-square h-auto w-full" onRemove={() => handleRemove(index)} />
                            <SortableHandle className="absolute left-1 top-1 z-10 flex size-9 items-center justify-center rounded-md bg-surface" />
                        </>}
                    </SortableList>
                )}
            </section>
            <section className="border-t border-line pt-5">
                <h3 className="admin-subtitle mb-3">{full ? "Remove a photo to choose another" : "Add another photo"}</h3>
                {!full && <ImageUploader categoryId={category.id} onChange={(imageUrl) => {
                    setUploadedImageUrls((current) => [...current, imageUrl]);
                    setSelectedImages((current) => current.length < MAX_IMAGES ? [...current, imageUrl] : current);
                    setDirty(true);
                }} />}
                {availableImages.length > 0 && <>
                    <p className="admin-label mt-4">Photos already in this category</p>
                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">{availableImages.map((imageUrl, index) => (
                        <button key={imageUrl} type="button" disabled={full} aria-label={`Add photo ${index + 1}`} onClick={() => handleAddImage(imageUrl)} className="aspect-square overflow-hidden rounded-md border border-line bg-fill hover:border-strong disabled:opacity-50"><img src={toProxyUrl(imageUrl)} alt="" className="size-full object-cover" /></button>
                    ))}</div>
                </>}
            </section>
        </AdminDialog>
    );
}
