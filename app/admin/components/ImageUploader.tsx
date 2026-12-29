"use client";

import { useState } from "react";
import { AdminAddPhoto, AdminPhoto } from "@/components/admin/AdminUI";
import { uploadFile } from "../utils";

export function ImageUploader({
  value,
  token,
  categoryId,
  subcategoryId,
  serviceItemId,
  onChange,
}: {
  value?: string;
  token?: string;
  categoryId?: number;
  subcategoryId?: number;
  serviceItemId?: number;
  onChange: (url: string) => void;
}) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const handleFile = async (files: FileList) => {
        const file = files[0];
        if (!file) return;
        setUploading(true); setError("");
        try {
            onChange(
                await uploadFile(file, token, {
                    categoryId,
                    subcategoryId,
                    serviceItemId,
                })
            );
        }
        catch (err: unknown) { setError(err instanceof Error ? err.message : "The photo could not be uploaded. Try again."); }
        finally { setUploading(false); }
    };

    return (
        <div>
            <div className="flex gap-3">
                {value && <AdminPhoto src={value} alt="photo" onRemove={() => onChange("")} />}
                <AdminAddPhoto label={value ? "Replace" : "Add photo"} busy={uploading} onFiles={files => void handleFile(files)} />
            </div>
            {error && <p role="alert" className="admin-field-error">{error}</p>}
        </div>
    );
}
