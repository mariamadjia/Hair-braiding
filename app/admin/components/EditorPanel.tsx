"use client";

import type { CategoriesData, CategorySummary, SubcategorySummary } from "@/lib/booking-types";
import { AdminAlert, AdminLoading, AdminPage, AdminPageHeader } from "@/components/admin/AdminUI";
import { RootEditor } from "./RootEditor";
import { CategoryEditor } from "./CategoryEditor";
import { SubcategoryEditor } from "./SubcategoryEditor";

type Selection =
    | { type: "root" }
    | { type: "category"; catSlug: string }
    | { type: "subcategory"; catSlug: string; subSlug: string };

export function EditorPanel({ 
    data, 
    selection, 
    setSelection, 
    token, 
    onUpdate,
    categorySummaries,
    subcategoryDetailsCache,
    onLoadSubcategorySummaries,
    onLoadSubcategoryDetail,
    isLoadingSubcategorySummaries,
    isLoadingSubcategoryDetail,
    loadingSubcategorySlug,
    onSubcategoryUpdate,
    onCategoryCreated,
    onCategoryDeleted,
    onCategoryUpdated,
    onCategorySummariesRefresh,
    onSubcategoryCreated,
    onSubcategoryDeleted,
    onSubcategoryUpdated,
    onSubcategorySummariesRefresh,
}: {
    data: CategoriesData;
    selection: Selection;
    setSelection: (s: Selection) => void;
    token: string;
    onUpdate: (data: CategoriesData | any) => void;
    categorySummaries: CategorySummary[];
    subcategoryDetailsCache: Map<string, any>;
    onLoadSubcategorySummaries: (categorySlug: string, token: string) => Promise<SubcategorySummary[]>;
    onLoadSubcategoryDetail: (slug: string, token: string) => Promise<any>;
    isLoadingSubcategorySummaries: boolean;
    isLoadingSubcategoryDetail: boolean;
    loadingSubcategorySlug: string | null;
    onSubcategoryUpdate?: (slug: string) => Promise<any>;
    onCategoryCreated?: (summary: CategorySummary) => void;
    onCategoryDeleted?: (slug: string) => void;
    onCategoryUpdated?: (summary: CategorySummary) => void;
    onCategorySummariesRefresh?: () => Promise<any>;
    onSubcategoryCreated?: (categorySlug: string, summary: SubcategorySummary) => void;
    onSubcategoryDeleted?: (categorySlug: string, subSlug: string) => void;
    onSubcategoryUpdated?: (categorySlug: string, summary: SubcategorySummary) => void;
    onSubcategorySummariesRefresh?: (categorySlug: string) => Promise<any>;
}) {
    const headers = { 
        "Content-Type": "application/json", 
        "Authorization": `Bearer ${token}`
    };

    const mutate = async (method: string, path: string, body?: object): Promise<any> => {
        const res = await fetch(`/api/admin/categories${path}`, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
            cache: "no-store",
        });
        
        if (!res.ok) {
            const payload = await res.json().catch(() => null);
            const nested = typeof payload?.error === "string" && payload.error.trim().startsWith("{")
                ? (() => { try { return JSON.parse(payload.error)?.error; } catch { return null; } })()
                : null;
            throw new Error(nested || payload?.error || payload?.message || `The changes could not be saved (${res.status}). Try again.`);
        }
        
        const text = await res.text();
        const result = text ? JSON.parse(text) : { success: true };

        // Only update data when a real category tree is returned
        if (result && Array.isArray(result.categories)) {
            onUpdate(result);
        }

        return result;
    };

    if (selection.type === "root") {
        return <RootEditor 
            data={data}
            categorySummaries={categorySummaries}
            token={token}
            headers={headers} 
            mutate={mutate} 
            setSelection={setSelection}
            onLoadSubcategoryDetail={onLoadSubcategoryDetail}
            onCategoryCreated={onCategoryCreated}
            onCategoryDeleted={onCategoryDeleted}
            onCategorySummariesRefresh={onCategorySummariesRefresh}
        />;
    }

    // Prefer full category data (includes flippingImages) over the lightweight summary.
    const catFromData = data.categories.find(c => c.slug === selection.catSlug);
    const catFromSummary = categorySummaries.find(s => s.slug === selection.catSlug);
    const cat = catFromData
        ? { ...catFromData, subcategories: catFromData.subcategories ?? [] } as any
        : catFromSummary
            ? { ...catFromSummary, subcategories: [], flippingImages: [] } as any
            : null;

    if (!cat) {
        return <AdminPage><AdminPageHeader title="Category not found" back={{ label: "All services", onClick: () => setSelection({ type: "root" }) }} /><AdminAlert tone="error">This category may have been removed. Go back and choose another one.</AdminAlert></AdminPage>;
    }

    if (selection.type === "category") {
        return <CategoryEditor 
            cat={cat} 
            token={token} 
            headers={headers} 
            mutate={mutate} 
            setSelection={setSelection}
            onLoadSubcategorySummaries={onLoadSubcategorySummaries}
            onLoadSubcategoryDetail={onLoadSubcategoryDetail}
            isLoadingSubcategorySummaries={isLoadingSubcategorySummaries}
            onSubcategoryCreated={onSubcategoryCreated}
            onSubcategoryDeleted={onSubcategoryDeleted}
            onSubcategorySummariesRefresh={onSubcategorySummariesRefresh}
        />;
    }

    const sub = subcategoryDetailsCache.get(selection.subSlug);

    if (!sub) {
        // While a save refreshes the page the style is briefly missing, so this never says "not found".
        return <AdminLoading label="Loading style…" />;
    }

    return <SubcategoryEditor cat={cat} sub={sub} token={token} headers={headers} mutate={mutate} setSelection={setSelection} onUpdate={onUpdate} data={data} onSubcategoryUpdate={onSubcategoryUpdate} />;
}
