import { describe, expect, it } from "vitest";
import type { BookingItem } from "./booking-types";
import { priceVariationLabel } from "./pricing-ranges";

const fixed = (name: string, price: string): BookingItem => ({ name, price, description: "", pricingMode: "FIXED" });
const byOption = (name: string, options: Record<string, string>): BookingItem => ({
    name, price: "", description: "", pricingMode: "BY_LENGTH",
    lengthOptions: Object.entries(options).map(([option, price]) => ({ name: option, price })),
});

describe("priceVariationLabel", () => {
    it("is empty for a single price", () => {
        expect(priceVariationLabel([fixed("Miracle Weaves", "250")])).toBeNull();
        expect(priceVariationLabel([])).toBeNull();
    });
    it("names what the price depends on", () => {
        const lengths = { Shoulder: "100", "Arm Pit": "125" };
        expect(priceVariationLabel([byOption("Small", lengths), byOption("Large", lengths)])).toBe("Varies by size and length");
        expect(priceVariationLabel([byOption("Flip-Over", { "Bra-Strap": "350", Waist: "400" })])).toBe("Varies by length");
        expect(priceVariationLabel([fixed("Small", "150"), fixed("Medium", "100")])).toBe("Varies by size");
        expect(priceVariationLabel([byOption("Loose", { small: "200", Standard: "150" })])).toBe("Varies by option");
    });
});
