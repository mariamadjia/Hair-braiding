"use client";

import { useState } from "react";
import { AdminAddPhoto, AdminPhoto } from "@/components/admin/AdminUI";
import { uploadFile } from "../utils";
import { validateFile, validateFiles } from "../utils/fileValidation";
import { compressImages } from "../utils/imageCompression";

export function MultiImageUploader({
  images,
  token,
  categoryId,
  subcategoryId,
  serviceItemId,
  large = false,
  onChange,
}: {
  images: string[];
  token: string;
  categoryId?: number;
  subcategoryId?: number;
  serviceItemId?: number;
  large?: boolean;
  onChange: (urls: string[]) => void;
}) {
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [error, setError] = useState("");

    const handleFiles = async (chosen: FileList) => {
        const files = Array.from(chosen);
        if (!files.length) return;
        
        // Validate all files before uploading
        const validation = validateFiles(files);
        if (!validation.valid) {
            setError(validation.errors.join(' '));
            return;
        }
        
        // Check if adding these files would exceed the limit (max 5 for categories)
        const maxPhotos = 5;
        if (images.length + files.length > maxPhotos) {
            setError(`You can have ${maxPhotos} photos at most. You have ${images.length} now.`);
            return;
        }
        
        setUploading(true); setUploadProgress(0); setError("");
        try {
            // Compress images before uploading
            setUploadProgress(20);
            const compressedFiles = await compressImages(files, {
                maxWidth: 1920,
                maxHeight: 1920,
                quality: 0.85,
                format: 'image/webp'
            });
            
            setUploadProgress(50);
            
            const urls: string[] = [];
            for (let i = 0; i < compressedFiles.length; i++) {
                const url = await uploadFile(compressedFiles[i], token, {
                    categoryId,
                    subcategoryId,
                    serviceItemId,
                });
                urls.push(url);
                setUploadProgress(50 + ((i + 1) / compressedFiles.length) * 50);
            }
            
            onChange([...images, ...urls]);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "The photo could not be uploaded. Try again.");
        } finally {
            setUploading(false);
            setUploadProgress(0);
        }
    };

    const remove = (idx: number) => onChange(images.filter((_, i) => i !== idx));

    const size = large ? "size-32 sm:size-40" : "size-24";
    return (
        <div>
            <div className={"flex flex-wrap gap-3"}>
                {images.map((url, i) => <AdminPhoto key={i} src={url} alt={`photo ${i + 1}`} className={size} onRemove={() => remove(i)} />)}
                <AdminAddPhoto multiple busy={uploading} busyLabel={`${Math.round(uploadProgress)}%`} accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif" onFiles={files => void handleFiles(files)} className={size} />
            </div>
            {error && <p role="alert" className="admin-field-error">{error}</p>}
        </div>
    );
}
