"use client";

/* Small parts shared by the admin gallery pages and their windows. */
import { useEffect, useState, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { AdminButton, confirmAction } from "@/components/admin/AdminUI";
import { SortableHandle } from "@/components/sortable/SortableList";
import { cn } from "@/lib/utils";

/** The gallery's black button. */
export const galleryDarkButton = "bg-ink text-surface hover:opacity-85";
/** A white round button that sits on top of a photo. */
export const galleryRoundButton = "flex size-10 items-center justify-center rounded-full border-0 bg-white text-neutral-800 shadow-md hover:bg-neutral-100 disabled:opacity-50";

export const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif";

export const GalleryHandle = ({ className }: { className?: string }) => <SortableHandle className={cn(galleryRoundButton, "rounded-full! text-neutral-800! hover:bg-neutral-100!", className)} />;

export const confirmClose = () => confirmAction({
    title: "Close without saving?",
    description: "Your changes will be lost.",
    confirmLabel: "Close without saving",
    cancelLabel: "Keep editing",
    danger: true,
});

/** What is not saved yet, beside Cancel and Save. */
export function GalleryFooter({ status, error, attention = false, saving, saveDisabled, saveLabel = "Save changes", onCancel, onSave }: {
    status?: ReactNode;
    /** Shown in place of the status when a save fails, so it is seen beside the button. */
    error?: string;
    attention?: boolean;
    saving: boolean;
    saveDisabled?: boolean;
    saveLabel?: string;
    onCancel: () => void;
    /** Leave out inside a form, where the button submits it. */
    onSave?: () => void;
}) {
    return (
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p role={error ? "alert" : "status"} className={cn("min-w-0 flex-1 empty:hidden", error ? "font-medium text-error" : attention ? "font-medium text-warning" : "text-soft")}>{error || status}</p>
            <div className="flex shrink-0 gap-2 max-sm:*:flex-1 sm:ml-auto">
                <AdminButton type="button" onClick={onCancel} disabled={saving}>Cancel</AdminButton>
                <AdminButton type={onSave ? "button" : "submit"} onClick={onSave} loading={saving} disabled={saveDisabled} className={galleryDarkButton}>{saving ? "Saving…" : saveLabel}</AdminButton>
            </div>
        </div>
    );
}

/** Photos can be dropped here or chosen from the device. */
export function PhotoDrop({ multiple = false, busy = false, busyLabel = "Uploading…", disabled = false, note, onFiles }: {
    multiple?: boolean;
    busy?: boolean;
    busyLabel?: string;
    disabled?: boolean;
    note?: ReactNode;
    onFiles: (files: File[]) => void;
}) {
    const [over, setOver] = useState(false);
    const off = busy || disabled;

    // A photo dropped just outside the box would otherwise open in the browser and close this page.
    useEffect(() => {
        const stop = (event: DragEvent) => { if (event.dataTransfer?.types.includes("Files")) event.preventDefault(); };
        window.addEventListener("dragover", stop);
        window.addEventListener("drop", stop);
        return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); };
    }, []);

    const send = (files: FileList | null) => {
        if (off || !files?.length) return;
        onFiles(multiple ? Array.from(files) : [files[0]]);
    };

    return (
        <label
            onDragOver={event => { event.preventDefault(); if (!off) setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={event => { event.preventDefault(); setOver(false); send(event.dataTransfer.files); }}
            className={cn("flex flex-col items-center gap-1 rounded-lg border-2 border-dashed border-line-strong px-4 py-5 text-center transition-colors focus-within:border-ink", off ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-ink hover:bg-subtle", over && "border-ink bg-subtle")}
        >
            <Upload className={cn("size-5", busy && "animate-pulse")} aria-hidden="true" />
            <span className="font-semibold" role={busy ? "status" : undefined}>{busy ? busyLabel : `Drop ${multiple ? "photos" : "a photo"} here, or tap to choose`}</span>
            {note && <span className="text-soft">{note}</span>}
            <input type="file" accept={PHOTO_ACCEPT} multiple={multiple} disabled={off} className="sr-only" onChange={event => { send(event.target.files); event.target.value = ""; }} />
        </label>
    );
}
