"use client";

import { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { AdminAlert, AdminDialog, AdminField, AdminLoading, confirmAction, notify } from "@/components/admin/AdminUI";
import { API_BASE_URL } from '@/lib/config/api';
import { GalleryImage } from "@/lib/api/gallery";
import { validateFile } from "../utils/fileValidation";
import { compressImages } from "../utils/imageCompression";
import { SortableList } from "@/components/sortable/SortableList";
import { confirmClose, GalleryFooter, GalleryHandle, galleryRoundButton, PhotoDrop } from "./gallery-ui";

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
    /** New photos are saved as soon as they upload, so the page behind needs to know. */
    onUploaded?: () => void;
}

export function EditSubcategoryModal({ subcategory, categoryId, onClose, onSave, onUploaded }: EditSubcategoryModalProps) {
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
    const [saveError, setSaveError] = useState("");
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
        if (dirty && !(await confirmClose())) return;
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
                if (!cancelled) setError("The newest photos could not be loaded. Close this window and try again.");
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

    const handleDelete = async (image: GalleryImage) => {
        if (images.length <= 1) {
            setError("Keep at least 1 photo.");
            return;
        }

        const agreed = await confirmAction({ title: "Delete this photo?", description: "It will be deleted when you save your changes.", confirmLabel: "Delete photo", cancelLabel: "Keep it", danger: true });
        if (!agreed) return;
        setDeletedImageIds(prev => [...prev, image.id]);
        setImages(prev => prev.filter(item => item.id !== image.id));
        setDirty(true);
    };

    const handleFileUpload = async (files: File[]) => {
        if (files.length === 0) return;
        setError(null);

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
        let uploaded = 0;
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
                uploaded++;
                setUploadProgress(50 + ((i + 1) / compressedFiles.length) * 50);
            }
            notify(`${compressedFiles.length} photo${compressedFiles.length > 1 ? 's' : ''} uploaded`);
        } catch (error) {
            console.error('Upload failed:', error);
            setError(error instanceof Error ? error.message : "The photos could not be uploaded. Try again.");
        } finally {
            if (uploaded > 0) onUploaded?.();
            setUploading(false);
            setUploadProgress(0);
        }
    };

    const handleSave = async () => {
        if (saving || uploading || loadingImages) return;

        if (!name.trim()) {
            setError("Add a style name.");
            return;
        }

        if (images.length < 1) {
            setError("Add at least 1 photo.");
            return;
        }

        setSaving(true);
        setError(null);
        setSaveError("");

        try {
            const imageIds = images.map((image) => image.id);

            await onSave(
                name.trim(),
                imageIds,
                deletedImageIds
            );
            
            setDirty(false);
        } catch (error) {
            console.error("Failed to save subcategory:", error);
            setSaveError(
                error instanceof Error
                    ? error.message
                    : "Your changes could not be saved. Try again."
            );
        } finally {
            setSaving(false);
        }
    };

    const deletedCount = deletedImageIds.length;
    const missing = !name.trim() ? "Add a style name" : !loadingImages && images.length < 1 ? "Add at least 1 photo" : "";
    const status = missing || (dirty
        ? deletedCount > 0 ? `Not saved yet. ${deletedCount} photo${deletedCount === 1 ? "" : "s"} will be deleted when you save.` : "Changes not saved yet"
        : "No unsaved changes");

    return (
        <AdminDialog size="lg" title={subcategory.name} description="The first photo is the cover." busy={saving || uploading} onClose={() => void handleClose()} onSubmit={event => { event.preventDefault(); void handleSave(); }} bodyClassName="space-y-6" footer={
            <GalleryFooter status={status} error={saveError} attention={Boolean(missing) || dirty} saving={saving} saveDisabled={Boolean(missing) || uploading || loadingImages} onCancel={() => void handleClose()} />
        }>
            {error && <AdminAlert tone="error" onDismiss={() => setError(null)}>{error}</AdminAlert>}
            <AdminField label="Style name" required>
                <input className="admin-input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); setError(null); }} />
            </AdminField>

            <section>
                <h3 className="mb-3 font-semibold">Photos{loadingImages ? "" : ` (${images.length})`}</h3>
                {loadingImages ? <AdminLoading label="Loading photos…" /> : images.length > 0 && (
                    <SortableList items={images} getId={image => image.id} getLabel={image => `photo ${images.indexOf(image) + 1}`} onReorder={(next) => { setImages(next); setDirty(true); }} disabled={saving} strategy="grid" ariaLabel="Style photos order" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3" itemClassName={(_, __, dragging) => `relative aspect-square overflow-hidden rounded-md bg-fill ${dragging ? "opacity-60" : ""}`}>
                        {(image, index) => (<>
                            <img src={image.imageUrl} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                            <GalleryHandle className="absolute left-2 top-2" />
                            <button
                                type="button"
                                onClick={() => void handleDelete(image)}
                                disabled={saving || images.length <= 1}
                                title={images.length <= 1 ? "Keep at least 1 photo" : "Delete photo"}
                                aria-label={`Delete photo ${index + 1}`}
                                className={`absolute right-2 top-2 ${galleryRoundButton} text-red-700`}
                            >
                                <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                            {index === 0 && <span className="absolute bottom-2 left-2 rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-semibold text-white">Cover</span>}
                        </>)}
                    </SortableList>
                )}
                <PhotoDrop
                    multiple
                    busy={uploading}
                    busyLabel={`${uploadProgress < 50 ? "Getting photos ready…" : "Uploading…"} ${Math.round(uploadProgress)}%`}
                    disabled={saving || loadingImages}
                    note="JPG, PNG, WebP or iPhone photos, up to 10MB each. New photos save right away."
                    onFiles={files => void handleFileUpload(files)}
                />
            </section>
        </AdminDialog>
    );
}
