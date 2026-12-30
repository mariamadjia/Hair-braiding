"use client";

import { useState, type FormEvent } from "react";
import { AdminAlert, AdminDialog, AdminField } from "@/components/admin/AdminUI";
import { confirmClose, GalleryFooter } from "./gallery-ui";

interface CreateSubcategoryModalProps {
    onClose: () => void;
    /** Rejects when the style could not be created. */
    onCreate: (name: string) => Promise<void>;
}

export function CreateSubcategoryModal({ onClose, onCreate }: CreateSubcategoryModalProps) {
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    const handleClose = async () => {
        if (name.trim() && !(await confirmClose())) return;
        onClose();
    };

    const handleCreate = async (event: FormEvent) => {
        event.preventDefault();
        if (saving) return;
        if (!name.trim()) {
            setError("Add a style name.");
            return;
        }

        setSaving(true);
        setError("");
        try {
            await onCreate(name.trim());
        } catch {
            setError("The style could not be added. Try again.");
            setSaving(false);
        }
    };

    return (
        <AdminDialog size="sm" title="Add a style" busy={saving} onClose={() => void handleClose()} onSubmit={handleCreate} bodyClassName="space-y-4" footer={
            <GalleryFooter saving={saving} saveDisabled={!name.trim()} saveLabel="Add style" onCancel={() => void handleClose()} />
        }>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            <AdminField label="Style name" required hint="You'll add its photos next.">
                <input className="admin-input" value={name} onChange={event => { setName(event.target.value); setError(""); }} autoFocus />
            </AdminField>
        </AdminDialog>
    );
}
