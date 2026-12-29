"use client";

import { useMemo, useState } from "react";
import type { CategoriesData, CategorySummary, BookingItem } from "@/lib/booking-types";
import { ChevronDown, ChevronRight, EyeOff, Image as ImageIcon, Plus } from "lucide-react";
import { AdminAlert, AdminButton, AdminCard, AdminEmptyState, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader, AdminSearch, confirmAction, notify } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { NewCategoryWizard } from "./NewCategoryWizard";
import { HiddenStyles } from "./HiddenStyles";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import { toProxyUrl } from "@/lib/utils/image";

type Selection =
    | { type: "root" }
    | { type: "category"; catSlug: string }
    | { type: "subcategory"; catSlug: string; subSlug: string };

const relativeTime = (value?: string) => {
    if (!value) return "Updated recently";

    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return "Updated recently";

    const elapsedDays = Math.max(0, Math.floor((Date.now() - timestamp) / 86_400_000));
    if (elapsedDays === 0) return "Updated today";
    if (elapsedDays === 1) return "Updated 1 day ago";
    if (elapsedDays < 7) return `Updated ${elapsedDays} days ago`;

    const weeks = Math.floor(elapsedDays / 7);
    if (weeks < 5) return `Updated ${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;

    const months = Math.floor(elapsedDays / 30);
    if (months < 12) return `Updated ${months} ${months === 1 ? "month" : "months"} ago`;

    const years = Math.floor(elapsedDays / 365);
    return `Updated ${years} ${years === 1 ? "year" : "years"} ago`;
};

const mobilePriceRange = (items: BookingItem[]) => {
    const prices = items.flatMap(item => item.lengthOptions?.length ? item.lengthOptions.map(option => Number(String(option.price ?? "").replace(/[^0-9.]/g, ""))) : [Number(String(item.price ?? "").replace(/[^0-9.]/g, ""))]).filter(value => Number.isFinite(value) && value > 0);
    if (!prices.length) return null;
    const low = Math.min(...prices); const high = Math.max(...prices);
    return low === high ? `$${low.toFixed(0)}` : `$${low.toFixed(0)} – $${high.toFixed(0)}`;
};

export function RootEditor({ data, categorySummaries, headers, mutate, setSelection, onLoadSubcategoryDetail, onCategoryCreated, onCategoryDeleted, onCategorySummariesRefresh, token }: {
    data: CategoriesData;
    categorySummaries: CategorySummary[];
    headers: Record<string, string>;
    mutate: (method: string, path: string, body?: object) => Promise<any>;
    setSelection: (s: Selection) => void;
    onLoadSubcategoryDetail: (slug: string, token: string) => Promise<any>;
    onCategoryCreated?: (summary: CategorySummary) => void;
    onCategoryDeleted?: (slug: string) => void;
    onCategorySummariesRefresh?: () => Promise<any>;
    token: string;
}) {
    const [adding, setAdding] = useState(false);
    const [hiddenVersion, setHiddenVersion] = useState(0);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [sortOrder, setSortOrder] = useState<"custom" | "newest" | "oldest" | "name">("custom");
    const [expandedMobileCategories, setExpandedMobileCategories] = useState<Set<string>>(() => new Set(categorySummaries[0]?.slug ? [categorySummaries[0].slug] : []));

    const visibleCategories = useMemo(() => {
        const normalizedQuery = query.trim().toLocaleLowerCase();
        const filtered = normalizedQuery ? categorySummaries.filter((category) => {
            const full = data.categories.find(entry => entry.slug === category.slug);
            return `${category.name} ${(full?.subcategories ?? []).map(style => style.name).join(" ")}`.toLocaleLowerCase().includes(normalizedQuery);
        }) : [...categorySummaries];

        return filtered.sort((left, right) => {
            if (sortOrder === "name") return left.name.localeCompare(right.name);
            if (sortOrder === "newest") {
                return new Date(right.updatedAt ?? 0).getTime() - new Date(left.updatedAt ?? 0).getTime();
            }
            if (sortOrder === "oldest") {
                return new Date(left.updatedAt ?? 0).getTime() - new Date(right.updatedAt ?? 0).getTime();
            }
            return (left.displayOrder ?? 0) - (right.displayOrder ?? 0);
        });
    }, [categorySummaries, data.categories, query, sortOrder]);

    const handleWizardDone = (summary: CategorySummary) => {
        onCategoryCreated?.(summary);
        setAdding(false);
        setSelection({ type: "root" });
    };

    const hide = async (category: CategorySummary) => {
        if (!(await confirmAction({ title: `Hide “${category.name}” and its styles?`, description: "Customers won’t see or book them. Prices, photos and existing bookings are kept, and you can show it again any time.", confirmLabel: "Hide" }))) return;
        try {
            await mutate("POST", "/visibility", { type: "category", id: category.id, visible: false });
            onCategoryDeleted?.(category.slug);
            setHiddenVersion(version => version + 1);
            notify(`“${category.name}” is hidden.`);
        } catch {
            setErrorMsg(`“${category.name}” could not be hidden. Try again.`);
        }
    };

    const persistCategoryOrder = async (reorderedSummaries: CategorySummary[]) => {
        try {
            const categoryIds = reorderedSummaries
                .map(cat => cat.id)
                .filter((id): id is number => id !== undefined);
            
            if (categoryIds.length === 0) {
                for (let i = 0; i < reorderedSummaries.length; i++) {
                    const cat = reorderedSummaries[i];
                    await fetch(`/api/admin/categories/${cat.slug}`, {
                        method: 'PUT',
                        headers,
                        body: JSON.stringify({ displayOrder: i })
                    });
                }
            } else {
                const response = await fetch(`/api/admin/categories/reorder`, {
                    method: 'POST',
                    headers: { ...headers, 'Content-Type': 'application/json' },
                    body: JSON.stringify(categoryIds)
                });
                if (!response.ok) throw new Error('Failed to reorder categories');
            }
            // Reload the shared category summaries so Services immediately
            // reflects the same order consumed by Gallery and booking.
            if (onCategorySummariesRefresh) {
                await onCategorySummariesRefresh();
            } else {
                await mutate("GET", "");
            }
            notify("Order saved.");
        } catch (error) {
            console.error('Failed to reorder categories:', error);
            setErrorMsg('The new order could not be saved. Try again.');
        }
    };

    if (adding) return <NewCategoryWizard token={token} mutate={mutate} onDone={handleWizardDone} onCancel={() => setAdding(false)} onCategorySummariesRefresh={onCategorySummariesRefresh} />;

    const open = (slug: string) => setSelection({ type: "category", catSlug: slug });
    const hideMenu = (category: CategorySummary) => <AdminMenu label={`More actions for ${category.name}`}><AdminMenuItem onClick={() => void hide(category)}><EyeOff />Hide from website</AdminMenuItem></AdminMenu>;

    return (
        <AdminPage>
            <AdminPageHeader title="Services" description="The braiding styles customers can book." actions={<AdminButton variant="primary" onClick={() => setAdding(true)}><Plus />New category</AdminButton>} />
            {errorMsg && <AdminAlert tone="error" onDismiss={() => setErrorMsg(null)}>{errorMsg}</AdminAlert>}
            <div>
                <div className="admin-toolbar">
                    <AdminSearch label="Search categories and styles" value={query} onChange={(event) => setQuery(event.target.value)} />
                    <select aria-label="Sort categories" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="admin-input">
                        <option value="custom">Website order</option>
                        <option value="newest">Recently updated</option>
                        <option value="oldest">Least recently updated</option>
                        <option value="name">Name A–Z</option>
                    </select>
                </div>
                {sortOrder === "custom" && visibleCategories.length > 1 && <p className="admin-meta mt-2 max-md:hidden">Drag a category to change the order on your website.</p>}
            </div>

            {visibleCategories.length === 0 ? (
                <AdminCard>{query.trim()
                    ? <AdminEmptyState title="No services found" description="Try a different search." action={<AdminButton onClick={() => setQuery("")}>Clear search</AdminButton>} />
                    : <AdminEmptyState title="No categories yet" description="Add your first category to start taking bookings." action={<AdminButton variant="primary" onClick={() => setAdding(true)}><Plus />New category</AdminButton>} />}</AdminCard>
            ) : <>
                {/* Phones: open a category in place and go straight to one of its styles. */}
                <div className="space-y-3 md:hidden">
                    {visibleCategories.map(category => {
                        const styles = data.categories.find(entry => entry.slug === category.slug)?.subcategories ?? [];
                        const expanded = expandedMobileCategories.has(category.slug);
                        return <AdminCard key={category.slug}>
                            <div className="flex items-center gap-2 p-2 pl-4">
                                <button type="button" aria-expanded={expanded} onClick={() => setExpandedMobileCategories(previous => { const next = new Set(previous); if (!next.delete(category.slug)) next.add(category.slug); return next; })} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
                                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{category.name}</span><span className="block text-soft">{plural(styles.length || category.styleCount || 0, "style")}</span></span>
                                    {expanded ? <ChevronDown className="size-4 text-faint" /> : <ChevronRight className="size-4 text-faint" />}
                                </button>
                                <AdminButton size="sm" onClick={() => open(category.slug)} aria-label={`Edit ${category.name}`}>Edit</AdminButton>
                                {hideMenu(category)}
                            </div>
                            {expanded && <div className="divide-y divide-line border-t border-line">
                                {styles.map(style => {
                                    const photo = style.galleryImages?.[0]?.imageUrl ?? style.images?.[0] ?? style.image;
                                    const price = mobilePriceRange(style.items ?? []);
                                    return <button key={style.slug} type="button" onClick={async () => { await onLoadSubcategoryDetail(style.slug, token); setSelection({ type: "subcategory", catSlug: category.slug, subSlug: style.slug }); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-subtle">
                                        {photo ? <img src={toProxyUrl(photo)} alt="" className="size-14 shrink-0 rounded-md object-cover" /> : <span className="grid size-14 shrink-0 place-items-center rounded-md bg-fill"><ImageIcon className="size-5 text-faint" /></span>}
                                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{style.name}</span><span className="block text-soft">{[plural(style.items?.length ?? 0, "size"), price].filter(Boolean).join(" · ")}</span></span>
                                        <ChevronRight className="size-4 text-faint" />
                                    </button>;
                                })}
                                {!styles.length && <button type="button" onClick={() => open(category.slug)} className="w-full px-4 py-6 text-center text-soft">{category.styleCount ? "Open to see its styles" : "No styles yet"}</button>}
                            </div>}
                        </AdminCard>;
                    })}
                </div>
                <AdminCard className="max-md:hidden">
                    <SortableList items={visibleCategories} getId={cat => cat.slug} getLabel={cat => cat.name} onReorder={(next) => { if (sortOrder === "custom") void persistCategoryOrder(next); }} disabled={sortOrder !== "custom"} ariaLabel="Service category order" className="divide-y divide-line" itemClassName="relative flex items-center gap-3 bg-surface py-2.5 pl-3 pr-4 first:rounded-t-lg last:rounded-b-lg hover:bg-subtle">
                        {cat => <>
                            {sortOrder === "custom" && <SortableHandle className="flex size-9 shrink-0 items-center justify-center" />}
                            <button type="button" onClick={() => open(cat.slug)} className="min-w-0 flex-1 py-1 text-left"><span className="block truncate font-medium">{cat.name}</span><span className="block text-soft">{plural(cat.styleCount ?? 0, "style")} · {relativeTime(cat.updatedAt)}</span></button>
                            <AdminButton size="sm" onClick={() => open(cat.slug)} aria-label={`Edit ${cat.name}`}>Edit</AdminButton>
                            {hideMenu(cat)}
                        </>}
                    </SortableList>
                </AdminCard>
            </>}
            <HiddenStyles reloadKey={hiddenVersion} mutate={mutate} onShown={() => onCategorySummariesRefresh?.()} />
        </AdminPage>
    );
}
