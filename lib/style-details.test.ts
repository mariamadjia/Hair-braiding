import { expect, it } from "vitest";
import type { BookingItem, BookingSubcategory } from "./booking-types";
import { allStyleDetails, styleDetails } from "./style-details";

const item = (name: string, lengths: Record<string, string> = {}, extra: Partial<BookingItem> = {}): BookingItem => ({
    name, price: "", description: "", pricingMode: "BY_LENGTH", ...extra,
    lengthOptions: Object.entries(lengths).map(([length, price]) => ({ name: length, price, notes: "$50.00 deposit required" })),
});
const style = (slug: string, items: BookingItem[], summary = ""): BookingSubcategory => ({ name: slug, slug, items, summary }) as BookingSubcategory;
const facts = (items: BookingItem[]) => Object.fromEntries(styleDetails("x", style("y", items)).facts.map(f => [f.label, f.value]));

it("shows the price range, sizes, lengths and deposit in order", () => {
    expect(facts([
        item("XSmall", { Tailbone: "520", Shoulder: "300" }),
        item("Jumbo", { "Arm Pit": "125", Shoulder: "100" }),
        item("Small(10-12 braids)", { Shoulder: "230" }),
    ])).toEqual({ Price: "$100 to $520", Sizes: "Jumbo to XSmall", Lengths: "Shoulder to tailbone", Deposit: "$50" });
});

it("leaves out what isn't saved", () => {
    expect(facts([item("Miracle Weaves", {}, { pricingMode: "FIXED", price: "250" })])).toEqual({ Price: "$250" });
    expect(facts([])).toEqual({});
});

it("counts choices that aren't sizes, and joins two with and", () => {
    expect(facts([item("2 Conrows", { "Man Bun": "35" }), item("4 Conrows", { "Man Bun": "75" })]).Options).toBe("2 to choose from");
    expect(facts([item("Small", { Waist: "9" }), item("Medium", { "Bra Strap": "8" })])).toMatchObject({ Sizes: "Medium and Small", Lengths: "Bra strap and waist" });
});

it("hides the deposit when saved amounts differ", () => {
    const other = item("Large", { Shoulder: "90" });
    other.lengthOptions![0].notes = "$75 deposit required";
    expect(facts([item("Small", { Shoulder: "80" }), other]).Deposit).toBeUndefined();
});

it("uses the saved description, else the default one", () => {
    const category = { name: "Box Braids", slug: "box-braids", subcategories: [style("knotless", []), style("other", [], " Mine. ")] };
    const details = allStyleDetails([category as never]);
    expect(details["box-braids/knotless"].description).toBe("Flat, light roots with no knot.");
    expect(details["box-braids/other"].description).toBe("Mine.");
});
