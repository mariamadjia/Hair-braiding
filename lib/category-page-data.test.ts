import { afterEach, expect, it, vi } from "vitest";
import { getCategorySubcategories } from "./category-page-data";

afterEach(() => vi.unstubAllGlobals());

it("corrects the stored Conrows spelling but keeps the link", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
        ok: true,
        json: async () => url.endsWith("/api/gallery") ? [] : {
            categories: [{ slug: "conrows", subcategories: [{ id: 1, name: "Flip-Over Conrows", slug: "flip-over-conrows" }] }],
        },
    })));
    const [style] = await getCategorySubcategories("conrows");
    expect(style).toMatchObject({ name: "Flip-Over Cornrows", slug: "flip-over-conrows" });
});
