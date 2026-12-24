import { describe, expect, it } from "vitest";
import type { BookingCategory, BookingItem } from "./booking-types";
import { serviceCopy, serviceName, startingPrice, styleSummary } from "./service-cards";

const item = (price: string): BookingItem => ({ name: "Small", price, description: "", pricingMode: "FIXED" });
const category = (name: string, styles: Record<string, string[]>): BookingCategory => ({
    name,
    slug: "test",
    subcategories: Object.entries(styles).map(([style, prices]) => ({ name: style, slug: style, items: prices.map(item) })),
});

describe("service cards", () => {
    it("tidies stored names and keeps new ones", () => {
        expect(serviceName("Box Braids Styles")).toBe("Box Braids");
        expect(serviceName("Conrows")).toBe("Cornrows");
        expect(serviceName("Kids Braids")).toBe("Kids Braids");
    });
    it("prefers text written in admin over the defaults", () => {
        expect(serviceCopy("twists", "My own words.").short).toBe("My own words.");
        expect(serviceCopy("twists", null).short).toBe("Light two-strand styles, from springs to Senegalese.");
        expect(serviceCopy("box-braids", "Explore this collection and choose the style that feels like you.").description)
            .toBe("Neat, classic braids, with or without knots at the root.");
    });
    it("summarises the styles inside a service", () => {
        expect(styleSummary(category("Conrows", { "Feedin Conrows  ( none stitched)": [], "Flip-Over Conrows": [], "Updo Ponytail": [] }), 2))
            .toBe("Feedin, Flip-Over +\u00a01\u00a0more");
        expect(styleSummary(category("Miracle Knots", { "Miracle Weaves": [], "Miracle Knots ( feed in method) ": [] })))
            .toBe("Miracle Weaves, Miracle Knots");
        expect(styleSummary(category("Faux Locs", { Soft: [] }))).toBe("Soft Locs");
        expect(styleSummary(category("Empty", {}))).toBeNull();
    });
    it("finds the lowest price and ignores missing or zero ones", () => {
        expect(startingPrice(category("Twists", { A: ["160", "93"], B: ["", "0"] }))).toEqual({ label: "$93", isFrom: true });
        expect(startingPrice(category("One", { A: ["130"] }))).toEqual({ label: "$130", isFrom: false });
        expect(startingPrice(category("None", { A: [""] }))).toBeNull();
    });
});
