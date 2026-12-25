import { describe, expect, it } from "vitest";
import type { BookingCategory, BookingItem } from "./booking-types";
import { serviceDescription, serviceItems, serviceName, startingPrice } from "./service-cards";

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
        expect(serviceDescription("twists", "My own words.")).toBe("My own words.");
        expect(serviceDescription("twists", null)).toBe("Light two-strand styles.");
        expect(serviceDescription("box-braids", "Explore this collection and choose the style that feels like you."))
            .toBe("Classic, with or without knots.");
    });
    it("finds the lowest price and ignores missing or zero ones", () => {
        const price = (styles: Record<string, string[]>) => startingPrice(serviceItems(category("Twists", styles)));
        expect(price({ A: ["160", "93"], B: ["", "0"] })).toBe("From $93");
        expect(price({ A: ["130"] })).toBe("$130");
        expect(price({ A: [""] })).toBeNull();
    });
});
