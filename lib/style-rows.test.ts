import { describe, expect, it } from "vitest";
import type { BookingItem } from "./booking-types";
import { hasLengths, sizeAndLengthSummary, styleDescription, styleTitle } from "./style-rows";

const item = (name: string, lengths: string[] = []): BookingItem => ({
    name, price: "", description: "", lengthOptions: lengths.map(length => ({ name: length, price: "100" })),
});

describe("style rows", () => {
    it("counts sizes and orders lengths, whatever order or spelling they are stored in", () => {
        expect(sizeAndLengthSummary([item("Medium", ["Tailbone", "Arm Pit"]), item("Small", ["Mid-Back", "shoulder"])])).toBe("2 sizes, shoulder to tailbone");
        expect(sizeAndLengthSummary([item("XSmall(12-16 braids)", ["Bra-Strap"]), item("Small(10-12 braids)", ["Waist"])])).toBe("2 sizes, bra strap to waist");
        expect(sizeAndLengthSummary([item("Small", ["Armpit"]), item("Medium", ["Arm pit"])])).toBe("2 sizes, armpit length");
    });
    it("does not call other options sizes or lengths", () => {
        expect(sizeAndLengthSummary([item("2 Feed-In Conrows", ["Bra Strap", "Waist"]), item("4 Feed-In Conrows", ["Waist"])])).toBe("Bra strap to waist");
        expect(sizeAndLengthSummary([item("Small", ["small parts"]), item("Medium", ["medium Part"])])).toBe("2 sizes");
        expect(sizeAndLengthSummary([item("4 Conrows", ["Man Bun", "Whole Head"])])).toBeNull();
        expect(sizeAndLengthSummary([])).toBeNull();
    });
    it("knows when clients pick a length", () => {
        expect(hasLengths([item("Small"), item("Medium", ["Waist"])])).toBe(true);
        expect(hasLengths([item("4 Conrows", ["Man Bun"])])).toBe(false);
    });
    it("prefers the saved description", () => {
        const style = { name: "Knotless", slug: "knotless", items: [] };
        expect(styleDescription("box-braids", { ...style, summary: "Mine." })).toBe("Mine.");
        expect(styleDescription("box-braids", { ...style, summary: "" })).toBe("Flat, light roots with no knot.");
        expect(styleDescription("twists", style)).toBeNull();
    });
    it("tidies names", () => {
        expect(styleTitle("Feedin Conrows  ( none stitched)")).toBe("Feedin Cornrows (none stitched)");
        expect(styleTitle("Miracle Knots ( feed in method) ")).toBe("Miracle Knots (feed in method)");
    });
});
