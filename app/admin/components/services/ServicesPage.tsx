"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronRight, Image as ImageIcon, Plus, Scissors } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminLoadError, AdminLoading, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader, AdminSearch, AdminTabs, confirmAction, confirmDiscard, notify } from "@/components/admin/AdminUI";
import { SortableHandle, SortableList } from "@/components/sortable/SortableList";
import type { BookingCategory, BookingSubcategory, CategorySummary } from "@/lib/booking-types";
import { toProxyUrl } from "@/lib/utils/image";
import { cn } from "@/lib/utils";
import { NewCategoryWizard } from "../NewCategoryWizard";
import { MoveButtons } from "./AddOns";
import { adminUrl, backendUrl, createSend, errorText, ServicesError } from "./api";
import { AddStyleDialog, CategoryDialog, GuidesDialog } from "./dialogs";
import { coverPhoto, groupPhotos, sortCategories, sortedStyles, styleIssues, stylePrices, updatedLabel, type ListOrder, type Photos, type StyleDetail } from "./model";
import { StylePanel } from "./StylePanel";

type Tab = "all" | "attention" | "hidden";
type HiddenItem = { id: number; name: string; type: "category" | "style"; note: string };
const ORDERS: Record<ListOrder, string> = { website: "Website order", name: "Name, A to Z", newest: "Recently updated", oldest: "Least recently updated" };

const WIDE = "(min-width: 75rem)";
const useWide = () => useSyncExternalStore(
    notifyChange => { const query = window.matchMedia(WIDE); query.addEventListener("change", notifyChange); return () => query.removeEventListener("change", notifyChange); },
    () => window.matchMedia(WIDE).matches,
    () => true,
);

/** All styles by category, with the chosen one open beside the list (or over it on small screens). */
export function ServicesPage({ token, categorySummaries, openCategory, onChanged, onSignedOut }: {
    token: string;
    /** Says when each category was last updated. */
    categorySummaries: CategorySummary[];
    /** The category to edit right away, when another page sent the owner here for it. */
    openCategory?: string;
    /** Something other pages show has changed. */
    onChanged: () => void;
    onSignedOut: () => void;
}) {
    const [send] = useState(() => createSend(token));
    const [categories, setCategories] = useState<BookingCategory[] | null>(null);
    const [photos, setPhotos] = useState<Photos | null>(null);
    const [hidden, setHidden] = useState<HiddenItem[] | null>(null);
    const [failed, setFailed] = useState("");
    const [error, setError] = useState("");
    const [tab, setTab] = useState<Tab>("all");
    const [query, setQuery] = useState("");
    const [order, setOrder] = useState<ListOrder>("website");
    const [ordering, setOrdering] = useState(false);
    const [selected, setSelected] = useState<number | null>(null);
    const [open, setOpen] = useState<"style" | "guides" | "wizard" | { category: string } | null>(openCategory ? { category: openCategory } : null);
    const [showing, setShowing] = useState("");
    const wide = useWide();
    const orderQueue = useRef(Promise.resolve());

    const loadHidden = async () => {
        try {
            const result = await send("GET", adminUrl("/categories/visibility"));
            setHidden([
                ...(result.categories ?? []).map((item: HiddenItem) => ({ id: item.id, name: item.name, type: "category", note: "Category and all its styles" })),
                ...(result.styles ?? []).map((item: HiddenItem & { categoryName?: string }) => ({ id: item.id, name: item.name, type: "style", note: `Style in ${item.categoryName}` })),
            ]);
        } catch { setHidden(null); }
    };
    const loadPhotos = async () => { try { setPhotos(groupPhotos(await send("GET", backendUrl("/api/gallery")))); } catch { /* The list still works; it just can't tell which styles have no photo. */ } };
    const loadCategories = async () => {
        setFailed("");
        try { setCategories((await send("GET", adminUrl("/categories"), undefined, "The services could not be loaded.")).categories ?? []); }
        catch (cause) {
            if (cause instanceof ServicesError && (cause.status === 401 || cause.status === 403)) return onSignedOut();
            setFailed(errorText(cause, "The services could not be loaded."));
        }
    };
    const loadAll = () => Promise.all([loadCategories(), loadPhotos(), loadHidden()]);
    useEffect(() => { void loadAll(); }, []);

    const all = categories ?? [];
    const current = useMemo(() => {
        for (const category of all) {
            const style = category.subcategories?.find(entry => entry.id === selected);
            if (style) return { category, style };
        }
        return null;
    }, [categories, selected]);
    const updatedAt = (slug: string) => categorySummaries.find(summary => summary.slug === slug)?.updatedAt;

    const canLeave = async () => document.documentElement.dataset.servicesDirty !== "true" || confirmDiscard("your changes to this style");
    const closeStyle = async () => {
        if (!(await canLeave())) return;
        const row = `style-row-${selected}`;
        setSelected(null);
        requestAnimationFrame(() => document.getElementById(row)?.focus());
    };
    const openStyle = async (id: number) => { if (id !== selected && await canLeave()) setSelected(id); };
    /** Leaves the open style, if that is all right, and then does something else. */
    const leaveFor = async (next: () => void) => { if (await canLeave()) { setSelected(null); setError(""); next(); } };

    const changeStyles = (categoryId: number | undefined, next: (styles: BookingSubcategory[]) => BookingSubcategory[]) => setCategories(list => (list ?? []).map(category => category.id === categoryId ? { ...category, subcategories: next(category.subcategories ?? []) } : category));

    const showDetail = (category: BookingCategory) => (detail: StyleDetail) => {
        changeStyles(category.id, styles => styles.map(style => style.id === detail.id ? { ...style, ...detail } : style));
        setPhotos(list => list && new Map(list).set(detail.id, (detail.galleryImages ?? []) as never));
    };

    /* ---------- Hide and show ---------- */

    const hide = async (type: "category" | "style", item: { id?: number; name: string }) => {
        const styles = type === "category";
        if (!(await canLeave())) return;
        if (!(await confirmAction({ title: styles ? `Hide “${item.name}” and its styles?` : `Hide “${item.name}”?`, description: `Customers won’t see or book ${styles ? "them" : "it"}. Prices, photos and existing bookings are kept, and you can show it again any time.`, confirmLabel: "Hide" }))) return;
        await send("POST", adminUrl("/categories/visibility"), { type, id: item.id, visible: false }, `“${item.name}” could not be hidden. Try again.`);
        setSelected(null); setOpen(null);
        setCategories(list => styles ? (list ?? []).filter(category => category.id !== item.id) : (list ?? []).map(category => ({ ...category, subcategories: category.subcategories?.filter(style => style.id !== item.id) })));
        notify(`“${item.name}” is hidden.`);
        onChanged();
        await loadHidden();
    };
    const showAgain = async (item: HiddenItem) => {
        setShowing(`${item.type}-${item.id}`); setError("");
        try {
            await send("POST", adminUrl("/categories/visibility"), { type: item.type, id: item.id, visible: true });
            // A category coming back can bring back styles that were hidden on their own.
            await loadAll();
            notify(`“${item.name}” is on your website again.`);
            onChanged();
        } catch { setError(`“${item.name}” could not be shown again. Try again.`); }
        finally { setShowing(""); }
    };

    /* ---------- Order ---------- */

    /** Saves one after the other, so quick taps can't arrive in the wrong order. */
    const saveOrder = (url: string, ids: (number | undefined)[]) => {
        setError("");
        orderQueue.current = orderQueue.current.then(async () => {
            try { await send("POST", url, ids); notify("Order saved."); onChanged(); }
            catch { setError("The new order could not be saved. This is the order on your website now."); await loadCategories(); }
        });
    };
    const numbered = <T,>(items: T[]) => items.map((item, displayOrder) => ({ ...item, displayOrder }));
    const orderCategories = (next: BookingCategory[]) => { setCategories(numbered(next)); saveOrder(adminUrl("/categories/reorder"), next.map(category => category.id)); };
    const orderStyles = (category: BookingCategory, next: BookingSubcategory[]) => { changeStyles(category.id, () => numbered(next)); saveOrder(adminUrl("/subcategories/reorder"), next.map(style => style.id)); };
    const moved = <T,>(items: T[], index: number, by: number) => { const next = [...items]; next.splice(index + by, 0, next.splice(index, 1)[0]); return next; };

    /* ---------- What is shown ---------- */

    if (open === "wizard") return <NewCategoryWizard token={token} mutate={(method, path, body) => send(method, adminUrl(`/categories${path}`), body)} onCancel={() => setOpen(null)} onDone={() => { setOpen(null); setTab("all"); setQuery(""); onChanged(); void loadAll(); }} />;

    const header = <AdminPageHeader title="Services" description="The braiding styles customers can book." actions={categories && <>
        <AdminMenu label="More service options" text="More">
            <AdminMenuItem onClick={() => void leaveFor(() => setOpen("wizard"))}>New category</AdminMenuItem>
            <AdminMenuItem onClick={() => setOpen("guides")}>Size and length guides</AdminMenuItem>
            <AdminMenuItem disabled={!all.length} onClick={() => void leaveFor(() => { setTab("all"); setOrder("website"); setQuery(""); setOrdering(true); })}>Change the order</AdminMenuItem>
            <p className="admin-meta mt-1 border-t border-line px-2.5 pb-1 pt-2" role="presentation">Show the list by</p>
            {(Object.keys(ORDERS) as ListOrder[]).map(value => <AdminMenuItem key={value} role="menuitemradio" aria-checked={order === value} className="justify-between" onClick={() => { setOrder(value); setOrdering(false); }}>{ORDERS[value]}{order === value && <Check />}</AdminMenuItem>)}
        </AdminMenu>
        <AdminButton variant="primary" disabled={!all.length} onClick={() => setOpen("style")}><Plus />Add style</AdminButton>
    </>} />;

    if (!categories) return <AdminPage>{header}{failed ? <AdminLoadError onRetry={() => void loadAll()}>{failed}</AdminLoadError> : <AdminLoading label="Loading services…" />}</AdminPage>;

    const styles = all.flatMap(category => category.subcategories ?? []);
    const attention = styles.filter(style => styleIssues(style, photos).length).length;
    const search = query.trim().toLowerCase();
    const tabs = [
        { value: "all" as const, label: "All styles", count: styles.length },
        ...(attention || tab === "attention" ? [{ value: "attention" as const, label: "Needs attention", count: attention }] : []),
        ...(hidden?.length || tab === "hidden" ? [{ value: "hidden" as const, label: "Hidden", count: hidden?.length ?? 0 }] : []),
    ];
    const groups = sortCategories(all, order, updatedAt).map(category => ({
        category,
        styles: sortedStyles(category).filter(style => (tab !== "attention" || styleIssues(style, photos).length > 0) && `${category.name} ${style.name}`.toLowerCase().includes(search)),
    })).filter(group => group.styles.length || (tab === "all" && !search));
    const hiddenFound = (hidden ?? []).filter(item => item.name.toLowerCase().includes(search));
    const thumbnail = (style: BookingSubcategory) => { const photo = coverPhoto(style, photos); return photo ? <img src={toProxyUrl(photo)} alt="" loading="lazy" className="size-12 shrink-0 rounded-md bg-fill object-cover" /> : <span className="grid size-12 shrink-0 place-items-center rounded-md bg-fill text-faint"><ImageIcon className="size-4" /></span>; };
    const nothing = (title: string, description: string) => <AdminCard><AdminEmptyState title={title} description={description} /></AdminCard>;
    const editedCategory = typeof open === "object" && open ? all.find(category => category.slug === open.category) : undefined;

    const list = ordering ? <>
        <div className="flex items-center justify-between gap-3"><p>Tap the arrows, or drag the dots. The order saves by itself.</p><AdminButton size="sm" variant="primary" autoFocus onClick={() => setOrdering(false)}>Done</AdminButton></div>
        <SortableList items={sortCategories(all, "website", updatedAt)} getId={category => category.slug} getLabel={category => category.name} onReorder={orderCategories} ariaLabel="Category order" className="space-y-4" itemClassName="admin-card relative">
            {(category, index) => {
                const inside = sortedStyles(category);
                return <>
                    <div className="flex items-center gap-1 px-2 py-1.5"><SortableHandle className="grid size-9 shrink-0 place-items-center" /><h2 className="admin-section-title min-w-0 flex-1 truncate">{category.name}</h2><MoveButtons name={category.name} first={index === 0} last={index === all.length - 1} onMove={by => orderCategories(moved(sortCategories(all, "website", updatedAt), index, by))} /></div>
                    <SortableList items={inside} getId={style => style.slug} getLabel={style => style.name} onReorder={next => orderStyles(category, next)} ariaLabel={`${category.name} style order`} itemClassName="flex items-center gap-1 border-t border-line bg-surface px-2 py-1.5 last:rounded-b-lg">
                        {(style, at) => <><SortableHandle className="grid size-9 shrink-0 place-items-center" />{thumbnail(style)}<span className="min-w-0 flex-1 truncate pl-2 font-medium">{style.name}</span><MoveButtons name={style.name} first={at === 0} last={at === inside.length - 1} onMove={by => orderStyles(category, moved(inside, at, by))} /></>}
                    </SortableList>
                </>;
            }}
        </SortableList>
    </> : tab === "hidden" ? hiddenFound.length ? <>
        <p className="text-soft">Customers can’t see or book these. Prices and photos are kept.</p>
        <AdminCard><ul className="divide-y divide-line">{hiddenFound.map(item => <li key={`${item.type}-${item.id}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <span className="min-w-0 flex-1"><span className="block font-medium [overflow-wrap:anywhere]">{item.name}</span><span className="block text-soft">{item.note}</span></span>
            <AdminButton size="sm" disabled={Boolean(showing)} loading={showing === `${item.type}-${item.id}`} onClick={() => void showAgain(item)} aria-label={`Show ${item.name} again`}>Show again</AdminButton>
        </li>)}</ul></AdminCard>
    </> : search ? nothing("No styles found", "Try a different search.") : nothing("Nothing is hidden", "Everything is on your website.") : <>
        {order !== "website" && <p className="text-soft">Shown by: {ORDERS[order].toLowerCase()}. <button type="button" className="admin-link" onClick={() => setOrder("website")}>Show website order</button></p>}
        {groups.map(({ category, styles: found }) => <AdminCard key={category.slug} aria-label={category.name} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 py-2 pl-4 pr-2 sm:pl-5">
                <div className="min-w-0"><h2 className="admin-section-title truncate">{category.name}</h2>{(order === "newest" || order === "oldest") && <p className="admin-meta">{updatedLabel(updatedAt(category.slug))}</p>}</div>
                <AdminButton size="sm" variant="ghost" onClick={() => setOpen({ category: category.slug })} aria-label={`Edit category ${category.name}`}>Edit category</AdminButton>
            </div>
            {found.length ? <ul>{found.map(style => {
                const issues = styleIssues(style, photos);
                const prices = stylePrices(style);
                const isOpen = style.id === selected;
                return <li key={style.slug} className="border-t border-line"><button id={`style-row-${style.id}`} type="button" aria-current={isOpen || undefined} onClick={() => void openStyle(style.id!)} className={cn("flex min-h-[4.25rem] w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-subtle focus-visible:-outline-offset-2 sm:px-5", isOpen && "bg-selected shadow-[inset_2px_0_var(--admin-strong)]")}>
                    {thumbnail(style)}
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{style.name}</span>{prices && <span className="block tabular-nums text-soft">{prices}</span>}{issues.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{issues.map(issue => <AdminBadge key={issue} tone="warning">{issue}</AdminBadge>)}</span>}</span>
                    <ChevronRight className="size-4 text-faint" />
                </button></li>;
            })}</ul> : <p className="px-4 pb-4 text-soft sm:px-5">No styles yet.</p>}
        </AdminCard>)}
        {!groups.length && (search ? nothing("No styles found", "Try a different search.")
            : tab === "attention" ? nothing("Nothing needs attention", "Every style has a photo and a size.")
            : <AdminCard><AdminEmptyState icon={<Scissors />} title="No services yet" description="Add a category to start your list." action={<AdminButton variant="primary" onClick={() => setOpen("wizard")}><Plus />New category</AdminButton>} /></AdminCard>)}
    </>;

    return (
        <AdminPage>
            {header}
            <AdminTabs label="Services" tabs={tabs} value={tab} onChange={next => { if (next !== tab) void leaveFor(() => { setTab(next); setOrdering(false); }); }} />
            {error && <AdminAlert tone="error" onDismiss={() => setError("")}>{error}</AdminAlert>}
            {failed && <AdminLoadError onRetry={() => void loadAll()}>{failed}</AdminLoadError>}
            {hidden === null && tab === "all" && !ordering && <HiddenProblem onRetry={loadHidden} />}
            <div className={cn("grid items-start gap-5", current && wide && "grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]")}>
                <div className="min-w-0 space-y-4">
                    {!ordering && <AdminSearch label="Search styles" value={query} onChange={event => setQuery(event.target.value)} />}
                    {list}
                </div>
                {current && <StylePanel key={current.style.id} send={send} token={token} category={current.category} style={{ id: current.style.id!, slug: current.style.slug, name: current.style.name }} categories={all} wide={wide} onDetail={showDetail(current.category)} onHide={() => hide("style", current.style)} onClose={() => void closeStyle()} />}
            </div>

            {open === "guides" && <GuidesDialog send={send} onClose={() => setOpen(null)} />}
            {open === "style" && <AddStyleDialog send={send} categories={sortCategories(all, "website", updatedAt)} onClose={() => setOpen(null)} onAdded={async (category, style) => {
                changeStyles(category.id, list => [...list, style]);
                setOpen(null); setTab("all"); setQuery(""); setOrdering(false); onChanged();
                notify(`“${style.name}” added.`);
                await openStyle(style.id);
            }} />}
            {editedCategory && <CategoryDialog key={editedCategory.slug} send={send} token={token} category={editedCategory} categories={all} onClose={() => setOpen(null)} onSaved={name => {
                setCategories(list => (list ?? []).map(category => category.id === editedCategory.id ? { ...category, name } : category));
                setOpen(null); onChanged(); notify("Category saved.");
            }} onHide={() => void hide("category", editedCategory).catch(cause => { setOpen(null); setError(errorText(cause, "The category could not be hidden. Try again.")); })} />}
        </AdminPage>
    );
}

/** Shown only once loading has had its chance, so it never flashes while the page opens. */
function HiddenProblem({ onRetry }: { onRetry: () => Promise<void> }) {
    const [late, setLate] = useState(false);
    useEffect(() => { const timer = window.setTimeout(() => setLate(true), 8000); return () => window.clearTimeout(timer); }, []);
    return late ? <AdminLoadError onRetry={() => { setLate(false); void onRetry().then(() => setLate(true)); }}>Hidden categories and styles could not be loaded.</AdminLoadError> : null;
}
