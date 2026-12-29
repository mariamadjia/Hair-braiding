"use client";

import { useState, useEffect } from "react";
import { AdminAddPhoto, AdminAlert, AdminButton, AdminDialog, AdminField, AdminLoading, AdminPhoto, confirmDiscard } from "@/components/admin/AdminUI";
import { API_BASE_URL } from '@/lib/config/api';
import { GalleryImage } from "@/lib/api/gallery";
import { validateFile } from "../utils/fileValidation";
import { compressImages } from "../utils/imageCompression";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";

interface EditSubcategoryModalProps {
    subcategory: {
        id: number;
        name: string;
        image?: string;
        images?: GalleryImage[];
    };
    categoryId: number;
    onClose: () => void;
    onSave: (
        name: string,
        imageIds: number[],
        deletedImageIds: number[]
    ) => Promise<void>;
}

export function EditSubcategoryModal({ subcategory, categoryId, onClose, onSave }: EditSubcategoryModalProps) {
    const [name, setName] = useState(subcategory.name);
    const [images, setImages] = useState<GalleryImage[]>(
        () => subcategory.images ?? []
    );
    const [deletedImageIds, setDeletedImageIds] = useState<number[]>([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [saving, setSaving] = useState(false);
    const [loadingImages, setLoadingImages] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);

    // Unsaved changes protection
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (dirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [dirty]);

    const handleClose = async () => {
        if (dirty && !(await confirmDiscard("your changes to this style"))) {
            return;
        }
        onClose();
    };

    useEffect(() => {
        let cancelled = false;

        const loadSubcategoryImages = async () => {
            setName(subcategory.name);
            setDeletedImageIds([]);
            setImages(subcategory.images ?? []);
            setLoadingImages(true);

            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/gallery/subcategory/${subcategory.id}`
                );

                if (!response.ok) {
                    throw new Error("Failed to load subcategory images");
                }

                let data: GalleryImage[] = await response.json();
                data = Array.isArray(data) ? data : [];

                // If no gallery records exist but the subcategory has a raw image URL,
                // register it as a gallery record so it appears in the modal.
                if (data.length === 0 && subcategory.image) {
                    try {
                        const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
                        const registerRes = await fetch(`${API_BASE_URL}/api/gallery/register-url`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                            },
                            body: JSON.stringify({
                                imageUrl: subcategory.image,
                                title: subcategory.name,
                                subcategoryId: subcategory.id,
                                categoryId,
                            }),
                        });
                        if (registerRes.ok) {
                            const registered = await registerRes.json();
                            data = [registered];
                        }
                    } catch (regErr) {
                        console.error("Failed to register existing subcategory image:", regErr);
                    }
                }

                if (!cancelled) {
                    setImages(data);
                }
            } catch (error) {
                console.error(
                    "Failed to load subcategory gallery images:",
                    error
                );
            } finally {
                if (!cancelled) {
                    setLoadingImages(false);
                }
            }
        };

        loadSubcategoryImages();

        return () => {
            cancelled = true;
        };
    }, [subcategory.id]);

    const handleDelete = (index: number) => {
        if (images.length <= 1) {
            setError("Keep at least one photo.");
            return;
        }
        const imageToDelete = images[index];
        setDeletedImageIds(prev => [...prev, imageToDelete.id]);
        const newImages = images.filter((_, i) => i !== index);
        setImages(newImages);
        setDirty(true);
    };

    const handleFileUpload = async (chosen: FileList) => {
        const files = Array.from(chosen);

        // Validate all files before uploading
        const validationErrors: string[] = [];
        const validFiles: File[] = [];

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const result = validateFile(file);
            if (!result.valid) {
                validationErrors.push(`${file.name}: ${result.error}`);
            } else {
                validFiles.push(file);
            }
        }

        if (validationErrors.length > 0) {
            setError(validationErrors.join(' '));
            return;
        }

        setUploading(true);
        setUploadProgress(0);
        try {
            const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
            
            // Compress images before uploading
            setUploadProgress(20);
            const compressedFiles = await compressImages(validFiles, {
                maxWidth: 1920,
                maxHeight: 1920,
                quality: 0.85,
                format: 'image/webp'
            });
            
            setUploadProgress(50);
            
            for (let i = 0; i < compressedFiles.length; i++) {
                const formData = new FormData();
                formData.append('file', compressedFiles[i]);
                formData.append('categoryId', categoryId.toString());
                formData.append('subcategoryId', subcategory.id.toString());
                formData.append('title', compressedFiles[i].name);

                const response = await fetch(`${API_BASE_URL}/api/gallery/upload`, {
                    method: 'POST',
                    headers: {
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: formData,
                });

                if (!response.ok) {
                    throw new Error(`${compressedFiles[i].name} could not be uploaded. Try again.`);
                }

                const uploadedImage = await response.json();
                setImages(prev => [...prev, uploadedImage]);
                setUploadProgress(50 + ((i + 1) / compressedFiles.length) * 50);
            }
            setSuccess(`${compressedFiles.length === 1 ? 'Photo' : `${compressedFiles.length} photos`} added.`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (error) {
            console.error('Upload failed:', error);
            setError(error instanceof Error ? error.message : "The photos could not be uploaded. Try again.");
        } finally {
            setUploading(false);
            setUploadProgress(0);
        }
    };

    const handleSave = async () => {
        if (saving) return;

        if (!name.trim()) {
            setError("Enter a name.");
            return;
        }

        if (images.length < 1) {
            setError("Add at least one photo.");
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const imageIds = images.map((image) => image.id);

            await onSave(
                name.trim(),
                imageIds,
                deletedImageIds
            );
            
            setSuccess("Style saved.");
            setTimeout(() => setSuccess(null), 3000);
            setDirty(false);
        } catch (error) {
            console.error("Failed to save subcategory:", error);
            setError(
                error instanceof Error
                    ? error.message
                    : "The style could not be saved. Try again."
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <AdminDialog size="lg" title={`Edit ${subcategory.name}`} description="The name and photos of this style." busy={saving} onClose={() => void handleClose()} onSubmit={event => { event.preventDefault(); void handleSave(); }} bodyClassName="space-y-5" footer={<>
            <AdminButton type="button" onClick={() => void handleClose()} disabled={saving}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving} disabled={!name.trim() || images.length < 1 || uploading || loadingImages}>Save changes</AdminButton>
        </>}>
            {error && <AdminAlert tone="error" onDismiss={() => setError(null)}>{error}</AdminAlert>}
            {success && <AdminAlert tone="success">{success}</AdminAlert>}
            <AdminField label="Name" required className="max-w-md"><input className="admin-input" required value={name} onChange={(e) => { setName(e.target.value); setDirty(true); setError(null); }} /></AdminField>
            <section>
                <h3 className="admin-label">Photos<span className="admin-required" aria-hidden="true"> *</span></h3>
                {loadingImages ? <AdminLoading label="Loading photos…" /> : <>
                    <p className="admin-helper mb-3 !mt-0">{images.length > 1 ? "Drag to change the order. " : ""}Use JPG, PNG, WebP or HEIC photos under 10 MB. Removed photos are deleted when you save.</p>
                    <SortableList items={images} getId={image => image.id} getLabel={image => image.title || "Photo"} onReorder={(next) => { setImages(next); setDirty(true); }} strategy="grid" ariaLabel="Photo order" className="grid grid-cols-3 gap-3 sm:grid-cols-5" itemClassName="relative">
                        {(image, index) => <>
                            <AdminPhoto src={image.imageUrl} alt={image.title || `photo ${index + 1}`} className="aspect-square h-auto w-full" onRemove={() => handleDelete(index)} />
                            <SortableHandle className="absolute left-1 top-1 z-10 flex size-9 items-center justify-center rounded-md bg-surface" />
                        </>}
                    </SortableList>
                    <AdminAddPhoto label="Add photos" multiple busy={uploading} busyLabel={`${Math.round(uploadProgress)}%`} disabled={saving} accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif" onFiles={files => void handleFileUpload(files)} className="mt-3 h-20 w-full" />
                </>}
            </section>
        </AdminDialog>
    );
}
