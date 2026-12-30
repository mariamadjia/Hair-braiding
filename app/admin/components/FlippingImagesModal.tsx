"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { AdminAlert, AdminDialog, notify } from "@/components/admin/AdminUI";
import { GalleryImage } from "@/lib/api/gallery";
import { toProxyUrl } from "@/lib/utils/image";
import { ImageUploader } from "./ImageUploader";
import { confirmClose, GalleryFooter, GalleryHandle, galleryRoundButton } from "./gallery-ui";
import { SortableList } from "@/components/sortable/SortableList";

interface FlippingImagesModalProps {
    category: {
        id: number;
        name: string;
        images?: string[];
    };
    allCategoryImages: GalleryImage[];
    fallbackImageUrls?: string[];
    onClose: () => void;
    /** Rejects when the photos could not be saved. */
    onSave: (imageUrls: string[]) => void | Promise<void>;
}

export function FlippingImagesModal({
  category,
  allCategoryImages,
  fallbackImageUrls = [],
  onClose,
  onSave,
}: FlippingImagesModalProps) {
    const [savedImages] = useState<string[]>(category.images || []);
    const [selectedImages, setSelectedImages] = useState<string[]>(savedImages);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploadedImageUrls, setUploadedImageUrls] = useState<string[]>([]);
    const [message, setMessage] = useState("");
    const [saveError, setSaveError] = useState("");

    const MIN_IMAGES = 2;
    const MAX_IMAGES = 5;
    const dirty = selectedImages.join("\n") !== savedImages.join("\n");

    const handleClose = async () => {
        if (dirty && !(await confirmClose())) return;
        onClose();
    };

    const handleRemove = (index: number) => {
        if (selectedImages.length <= MIN_IMAGES) {
            setMessage(`Keep at least ${MIN_IMAGES} photos so they can take turns.`);
            return;
        }
        const newImages = selectedImages.filter((_, i) => i !== index);
        setSelectedImages(newImages);
        setMessage("");
    };

    const handleAddImage = (imageUrl: string) => {
        if (selectedImages.length >= MAX_IMAGES) {
            setMessage(`You can have up to ${MAX_IMAGES} photos.`);
            return;
        }

        if (selectedImages.includes(imageUrl)) {
            setMessage("This photo is already showing.");
            return;
        }

        setSelectedImages([...selectedImages, imageUrl]);
        setMessage("");
    };

    const handleSave = async () => {
        if (selectedImages.length < MIN_IMAGES) {
            setMessage(`Choose at least ${MIN_IMAGES} photos.`);
            return;
        }
        setSaving(true);
        setSaveError("");
        try {
            await onSave(selectedImages);
        } catch {
            setSaveError("The rotating photos could not be saved. Try again.");
        } finally {
            setSaving(false);
        }
    };

    const allSelectableImageUrls = Array.from(
        new Set([
            ...fallbackImageUrls,
            ...allCategoryImages.map((image) => image.imageUrl),
            ...uploadedImageUrls,
            // So a photo that was taken out can be put back.
            ...savedImages,
        ])
    );

    const availableImages = allSelectableImageUrls.filter(
        (imageUrl) => !selectedImages.includes(imageUrl)
    );

    const tooFew = selectedImages.length < MIN_IMAGES;
    const full = selectedImages.length >= MAX_IMAGES;

    return (
        <AdminDialog size="lg" title={`${category.name}: rotating photos`} description={`These take turns on the category's card. Choose ${MIN_IMAGES} to ${MAX_IMAGES}.`} busy={saving || uploading} onClose={() => void handleClose()} bodyClassName="space-y-5" footer={
            <GalleryFooter
                status={tooFew ? `Choose at least ${MIN_IMAGES} photos` : dirty ? "Changes not saved yet" : "No unsaved changes"}
                error={saveError}
                attention={tooFew || dirty}
                saving={saving}
                saveDisabled={tooFew || uploading}
                onCancel={() => void handleClose()}
                onSave={() => void handleSave()}
            />
        }>
            {message && <AdminAlert tone="warning" onDismiss={() => setMessage("")}>{message}</AdminAlert>}
            <section>
                <h3 className="mb-3 font-semibold">Showing now ({selectedImages.length} of {MAX_IMAGES})</h3>
                {selectedImages.length === 0 ? (
                    <p className="rounded-lg border-2 border-dashed border-line-strong py-8 text-center text-soft">No photos yet. Add some below.</p>
                ) : (
                    <SortableList items={selectedImages} getId={imageUrl => imageUrl} getLabel={imageUrl => `photo ${selectedImages.indexOf(imageUrl) + 1}`} onReorder={setSelectedImages} disabled={saving} strategy="grid" ariaLabel="Rotating photos order" className="grid grid-cols-2 gap-3 sm:grid-cols-3" itemClassName={(_, __, dragging) => `relative aspect-square overflow-hidden rounded-md bg-fill ${dragging ? "opacity-60" : ""}`}>
                        {(imageUrl, index) => (<>
                            <img src={toProxyUrl(imageUrl)} alt={`Rotating photo ${index + 1}`} className="size-full object-cover" />
                            <GalleryHandle className="absolute left-2 top-2" />
                            <button
                                type="button"
                                onClick={() => handleRemove(index)}
                                disabled={saving || selectedImages.length <= MIN_IMAGES}
                                title={selectedImages.length <= MIN_IMAGES ? `Keep at least ${MIN_IMAGES} photos` : "Take out of rotation"}
                                aria-label={`Take photo ${index + 1} out of rotation`}
                                className={`absolute right-2 top-2 ${galleryRoundButton}`}
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                            <span className="absolute bottom-2 left-2 rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-semibold text-white">{index + 1}</span>
                        </>)}
                    </SortableList>
                )}
                {selectedImages.length === MIN_IMAGES && <p className="mt-2 text-soft">Keep at least {MIN_IMAGES} photos. Add another before taking one out.</p>}
            </section>

            <section className="space-y-4 border-t border-line pt-5">
                <h3 className="font-semibold">{full ? `You have ${MAX_IMAGES}, the most allowed. Take one out to add another.` : "Add photos"}</h3>
                {!full && <>
                    <ImageUploader
                        categoryId={category.id}
                        onBusyChange={setUploading}
                        onChange={(imageUrl) => {
                            setUploadedImageUrls((current) => [...current, imageUrl]);
                            if (selectedImages.length < MAX_IMAGES) {
                                setSelectedImages((current) => [...current, imageUrl]);
                                notify("Photo added. Save to show it.");
                            } else {
                                setMessage("Photo uploaded. Take one out before adding it.");
                            }
                        }}
                    />
                    {availableImages.length === 0 ? (
                        <p className="text-soft">All photos from this category are already showing.</p>
                    ) : (
                        <div>
                            <p className="mb-2 text-soft">Or tap one of this category&apos;s photos</p>
                            <div className="grid grid-cols-3 gap-2 p-0.5 sm:grid-cols-6">
                                {availableImages.map((imageUrl, index) => (
                                    <button key={imageUrl} type="button" disabled={saving || uploading} onClick={() => handleAddImage(imageUrl)} aria-label={`Add category photo ${index + 1}`} className="aspect-square overflow-hidden rounded-md bg-fill hover:ring-2 hover:ring-ink disabled:opacity-50">
                                        <img src={toProxyUrl(imageUrl)} alt="" loading="lazy" className="size-full object-cover" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </>}
            </section>
        </AdminDialog>
    );
}
