import { describe, expect, it } from "vitest";
import { matchesStyleSearch, styleSearchText } from "./style-search";

const conrows = styleSearchText(["Conrows", "Feedin Conrows  ( none stitched)", null, "2 Feed-In Conrows"]);
const knotless = styleSearchText(["Box Braids Styles", "Knotless", "", "Small", "Medium"]);
const bohemian = styleSearchText(["Box Braids Styles", "Bohemian", undefined]);

describe("style search", () => {
    it.each(["cornrow", "cornrows", "corn", "conrow", "Feed-In", "feed in cornrows"])("finds conrows with %s", query => {
        expect(matchesStyleSearch(conrows, query)).toBe(true);
    });

    it("matches words in any order, including sizes", () => {
        expect(matchesStyleSearch(knotless, "small knotless")).toBe(true);
        expect(matchesStyleSearch(knotless, "knotless jumbo")).toBe(false);
    });

    it("finds bohemian styles with boho", () => {
        expect(matchesStyleSearch(bohemian, "boho")).toBe(true);
        expect(matchesStyleSearch(knotless, "boho")).toBe(false);
    });

    it("matches everything for a blank query", () => {
        expect(matchesStyleSearch(knotless, "  ")).toBe(true);
    });
});
