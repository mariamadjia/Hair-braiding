"use client";

import { useState } from "react";
import { AdminAlert, AdminPhoto } from "@/components/admin/AdminUI";
import { uploadFile } from "../utils";
import { PhotoDrop } from "./gallery-ui";

export function ImageUploader({
  value,
  token,
  categoryId,
  subcategoryId,
  serviceItemId,
  note = "JPG, PNG, WebP or iPhone photos, up to 10MB.",
  onBusyChange,
  onChange,
}: {
  value?: string;
  token?: string;
  categoryId?: number;
  subcategoryId?: number;
  serviceItemId?: number;
  note?: string;
  onBusyChange?: (busy: boolean) => void;
  onChange: (url: string) => void;
}) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const handleFile = async (file: File) => {
        setUploading(true); onBusyChange?.(true); setError("");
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
        finally { setUploading(false); onBusyChange?.(false); }
    };

    return (
        <div className="space-y-3">
            {value && <AdminPhoto src={value} alt="photo" onRemove={() => onChange("")} />}
            <PhotoDrop busy={uploading} note={note} onFiles={([file]) => void handleFile(file)} />
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
        </div>
    );
}
