"use client";

import { Save, Loader2, AlertCircle } from "lucide-react";
import { AdminButton } from "@/components/admin/AdminUI";
import { cn } from "@/lib/utils";

type StickySaveBarProps = {
    onSave: () => void;
    saving: boolean;
    hasUnsavedChanges: boolean;
    error?: string | null;
    success?: boolean;
    saveLabel?: string;
};

export default function StickySaveBar({
    onSave,
    saving,
    hasUnsavedChanges,
    error,
    saveLabel = "Save Changes"
}: StickySaveBarProps) {
    if (!hasUnsavedChanges && !saving && !error) {
        return null;
    }

    return (
        <div className="sticky bottom-0 z-30 -mx-4 mt-6 border-t border-line bg-surface sm:-mx-6 lg:-mx-8">
            <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
                <div className="flex items-center gap-3">
                    {hasUnsavedChanges && (
                        <div className="flex items-center gap-2 text-soft">
                            <AlertCircle className="h-4 w-4" />
                            <span className="text-sm font-medium">Unsaved changes</span>
                        </div>
                    )}
                    {error && (
                        <div className="flex items-center gap-2 text-error">
                            <AlertCircle className="h-4 w-4" />
                            <span className="text-sm">{error}</span>
                        </div>
                    )}
                </div>

                <AdminButton variant="primary"
                    onClick={onSave}
                    disabled={saving}
                >
                    {saving ? (
                        <>
                            <Loader2 className="animate-spin" />
                            Saving...
                        </>
                    ) : (
                        <>
                            <Save />
                            {saveLabel}
                        </>
                    )}
                </AdminButton>
            </div>
        </div>
    );
}
