"use client";

import { useEffect, useState } from "react";
import { AdminAlert, AdminButton, AdminCard, AdminCardHeader, AdminLoadError } from "@/components/admin/AdminUI";

type HiddenItem = { id: number; name: string; slug: string; categoryName?: string };
type Hidden = { categories: HiddenItem[]; styles: HiddenItem[] };

/** What the salon has hidden, with a way to bring each one back. Shows nothing when nothing is hidden. */
export function HiddenStyles({ reloadKey, mutate, onShown }: {
    reloadKey: number;
    mutate: (method: string, path: string, body?: object) => Promise<any>;
    onShown: () => Promise<any> | void;
}) {
    const [hidden, setHidden] = useState<Hidden | null>(null);
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let current = true;
        fetch("/api/admin/categories/visibility", { cache: "no-store" })
            .then(response => response.ok ? response.json() : Promise.reject(new Error()))
            .then(result => { if (current) { setHidden(result); setFailed(false); } })
            .catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [reloadKey, attempt]);

    if (failed) return <AdminLoadError onRetry={() => setAttempt(value => value + 1)}>Hidden categories and styles could not be loaded.</AdminLoadError>;

    const rows = [
        ...(hidden?.categories ?? []).map(item => ({ ...item, type: "category" as const, note: "Category and all its styles" })),
        ...(hidden?.styles ?? []).map(item => ({ ...item, type: "style" as const, note: `Style in ${item.categoryName}` })),
    ];
    if (!rows.length) return null;

    const showAgain = async (row: (typeof rows)[number]) => {
        setBusy(`${row.type}-${row.id}`);
        setError(null);
        try {
            await mutate("POST", "/visibility", { type: row.type, id: row.id, visible: true });
            setHidden(previous => previous && {
                categories: previous.categories.filter(item => row.type !== "category" || item.id !== row.id),
                styles: previous.styles.filter(item => row.type !== "style" || item.id !== row.id),
            });
            // A category coming back can bring back styles that were hidden on their own.
            setAttempt(value => value + 1);
            await onShown();
        } catch {
            setError(`"${row.name}" could not be shown again. Try again.`);
        } finally {
            setBusy(null);
        }
    };

    return (
        <AdminCard aria-labelledby="hidden-styles-title">
            <AdminCardHeader id="hidden-styles-title" title="Hidden from your website" description="Customers can’t see or book these. Prices and photos are kept." />
            {error && <AdminAlert tone="error" className="m-4">{error}</AdminAlert>}
            <ul className="divide-y divide-line">
                {rows.map(row => (
                    <li key={`${row.type}-${row.id}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        <span className="min-w-0 flex-1"><span className="block break-words font-medium">{row.name}</span><span className="block text-soft">{row.note}</span></span>
                        <AdminButton size="sm" disabled={busy !== null} loading={busy === `${row.type}-${row.id}`} onClick={() => void showAgain(row)} aria-label={`Show ${row.name} again`}>Show again</AdminButton>
                    </li>
                ))}
            </ul>
        </AdminCard>
    );
}
