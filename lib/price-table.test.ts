import { describe, expect, it } from "vitest";
import type { BookingItem } from "./booking-types";
import { priceTable } from "./price-table";

const fixed = (name: string, price: string): BookingItem => ({ name, price, description: "", pricingMode: "FIXED" });
const byLength = (name: string, options: Record<string, string>, extra: Partial<BookingItem> = {}): BookingItem => ({
    name, price: "999", description: "", pricingMode: "BY_LENGTH",
    lengthOptions: Object.entries(options).map(([option, price]) => ({ name: option, price })), ...extra,
});

describe("priceTable", () => {
    it("is empty when there is only one price", () => {
        expect(priceTable([])).toBeNull();
        expect(priceTable([fixed("Miracle Weaves", "250")])).toBeNull();
    });

    it("puts sizes across, lengths down, and matches different spellings", () => {
        expect(priceTable([byLength("Small", { "Mid-Back": "330", "Arm Pit": "260" }), byLength("Jumbo", { Armpit: "125", "Mid back": "170", Waist: "200" })])).toEqual({
            heading: "Length",
            columns: ["Jumbo", "Small"],
            rows: [
                { label: "Armpit", prices: ["$125", "$260"] },
                { label: "Mid-back", prices: ["$170", "$330"] },
                { label: "Waist", prices: ["$200", null] },
            ],
        });
    });

    it("puts long names down the side", () => {
        expect(priceTable([byLength("4 Conrows", { "Man Bun": "75", "Whole Head": "100" }), byLength("2 Conrows", { "Man Bun": "35", "Whole Head": "45" })])).toEqual({
            heading: "Style",
            columns: ["Man Bun", "Whole Head"],
            rows: [{ label: "2 Cornrows", prices: ["$35", "$45"] }, { label: "4 Cornrows", prices: ["$75", "$100"] }],
        });
        expect(priceTable([byLength("Small(10-12 braids)", { Waist: "310" }), byLength("Medium(6-8 braids)", { Waist: "220" })])?.rows.map(row => row.label)).toEqual(["Medium (6-8 braids)", "Small (10-12 braids)"]);
    });

    it("lists one price per line when nothing lines up", () => {
        const expected = { heading: "Size", columns: ["Price"], rows: [{ label: "Medium", prices: ["$200"] }, { label: "Small", prices: ["$280"] }] };
        expect(priceTable([fixed("Small", "280"), fixed("Medium", "200")])).toEqual(expected);
        expect(priceTable([byLength("Small", { "small parts": "280" }), byLength("Medium", { "medium Part": "200" })])).toEqual(expected);
        expect(priceTable([byLength("loose - small", { small: "200", Standard: "150" })])).toEqual({
            heading: "Option", columns: ["Price"], rows: [{ label: "Small", prices: ["$200"] }, { label: "Standard", prices: ["$150"] }],
        });
    });

    it("shows both prices when knotless costs more", () => {
        const table = priceTable([byLength("Small", { Waist: "300", Hip: "320" }, { foundationChoicesEnabled: true, knotlessPriceAdjustment: "20" })]);
        expect(table?.rows[0].prices).toEqual(["$300 – $320"]);
    });
});
