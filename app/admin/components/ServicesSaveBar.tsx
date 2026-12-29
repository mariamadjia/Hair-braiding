"use client";

import { AdminSaveBar } from "@/components/admin/AdminUI";

/** The save bar at the bottom of the braid book editors. */
export function ServicesSaveBar({ visible, saving, disabled = false, onSave, onDiscard, saveLabel, statusLabel }: {
    visible: boolean;
    saving: boolean;
    disabled?: boolean;
    onSave: () => void;
    onDiscard: () => void;
    saveLabel?: string;
    statusLabel?: string;
}) {
    if (!visible && !saving) return null;
    return <AdminSaveBar className="admin-savebar-sticky" saving={saving} disabled={disabled} onSave={onSave} onDiscard={onDiscard} saveLabel={saveLabel} status={statusLabel} />;
}
