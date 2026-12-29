"use client";

import { useEffect, useState } from "react";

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

    if (failed) return (
        <p className="text-sm text-neutral-500">
            Hidden categories and styles could not be loaded.{" "}
            <button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-11 font-semibold underline">Try again</button>
        </p>
    );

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
            setError(`"${row.name}" could not be shown again. Please try again.`);
        } finally {
            setBusy(null);
        }
    };

    return (
        <section aria-labelledby="hidden-styles-title" className="border-t border-[#e8e3dc] pt-5 dark:border-neutral-700">
            <h3 id="hidden-styles-title" className="text-base font-semibold text-neutral-950 dark:text-white">Hidden from your website</h3>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Clients can’t see or book these. Prices and photos are kept.</p>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <ul className="mt-3 divide-y divide-[#e8e3dc] rounded-xl border border-[#e8e3dc] bg-white dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-900">
                {rows.map(row => (
                    <li key={`${row.type}-${row.id}`} className="flex items-center gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1">
                            <span className="block break-words text-sm font-semibold text-neutral-950 dark:text-white">{row.name}</span>
                            <span className="mt-0.5 block text-xs text-neutral-500">{row.note}</span>
                        </span>
                        <button type="button" disabled={busy !== null} onClick={() => void showAgain(row)}
                            aria-label={`Show ${row.name} again`}
                            className="min-h-11 shrink-0 rounded-lg border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 hover:border-neutral-950 disabled:opacity-50 dark:border-neutral-600 dark:text-neutral-100">
                            {busy === `${row.type}-${row.id}` ? "Saving…" : "Show again"}
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}
