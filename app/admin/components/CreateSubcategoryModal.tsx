"use client";

import { useState } from "react";
import { AdminAlert, AdminButton, AdminDialog, AdminField } from "@/components/admin/AdminUI";

interface CreateSubcategoryModalProps {
    onClose: () => void;
    /** Rejects when the style could not be created. */
    onCreate: (name: string) => Promise<void>;
}

export function CreateSubcategoryModal({ onClose, onCreate }: CreateSubcategoryModalProps) {
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    const create = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!name.trim() || saving) return;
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
        <AdminDialog size="sm" title="New style" busy={saving} onClose={onClose} onSubmit={create} bodyClassName="space-y-4" footer={<>
            <AdminButton type="button" onClick={onClose} disabled={saving}>Cancel</AdminButton>
            <AdminButton type="submit" variant="primary" loading={saving} disabled={!name.trim()}>Add style</AdminButton>
        </>}>
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            <AdminField label="Name" required hint="You can add photos next."><input className="admin-input" value={name} onChange={(event) => setName(event.target.value)} autoFocus required /></AdminField>
        </AdminDialog>
    );
}
