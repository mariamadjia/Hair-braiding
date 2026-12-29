import { describe, expect, it } from "vitest";
import { braidCountLabel, comparedSizes, sizeGuideFor, type GuideSettings } from "./guides";

const names = ["XSmall", "Small", "Smedium", "Medium", "Large", "Jumbo"];
const guides: GuideSettings = {
    lengthGuideEnabled: true, sizeGuideEnabled: true,
    sizes: names.map((name, i) => ({ id: i + 1, guideKey: name.toLowerCase(), displayName: name, displayOrder: i, imageUrl: name === "Jumbo" ? null : `/api/gallery/image/${name}.webp` })),
};
const items = (...list: string[]) => list.map(name => ({ name }));

describe("comparing sizes", () => {
    it("runs from biggest to smallest however the style orders its sizes, and points back to each one", () => {
        const offered = items("XSmall", "Small", "Large");
        const compared = comparedSizes(offered, guides);
        expect(compared.map(size => size.name)).toEqual(["Large", "Small", "XSmall"]);
        expect(compared.map(size => offered[size.index].name)).toEqual(["Large", "Small", "XSmall"]);
    });
    it("leaves out sizes without a picture or a guide", () => {
        expect(comparedSizes(items("Jumbo", "Medium", "Small(10-12 braids)", "Man Bun"), guides).map(size => size.name)).toEqual(["Medium"]);
    });
    it("shows nothing while the guide is off or not loaded", () => {
        expect(comparedSizes(items("Small", "Large"), { ...guides, sizeGuideEnabled: false })).toEqual([]);
        expect(comparedSizes(items("Small", "Large"), null)).toEqual([]);
    });
    it("says about how many braids, and nothing for a size without a count", () => {
        expect(braidCountLabel("large")).toBe("About 22 braids");
        expect(braidCountLabel("jumbo")).toBeNull();
    });
    it("uses a size's own guide before its name", () => {
        expect(sizeGuideFor({ name: "Tiny", sizeGuideKey: "xsmall" }, guides)?.displayName).toBe("XSmall");
        expect(sizeGuideFor({ name: "Extra Small" }, guides)?.displayName).toBe("XSmall");
        expect(sizeGuideFor(null, guides)).toBeUndefined();
    });
});
