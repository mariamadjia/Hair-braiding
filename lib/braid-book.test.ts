import { describe, expect, it } from "vitest";
import type { BookingCategory } from "@/lib/booking-types";
import { automaticPrice, bookingPrices, braidBookPages, braidBookPrice, cleanBraidBook, DEFAULT_BRAID_BOOK, parseBraidBook, wearTimeLabel } from "./braid-book";

const item = (price: string) => ({ name: "Medium", price, description: "" });
const categories = [
    {
        name: "Box Braids Styles", slug: "box-braids", items: [],
        subcategories: [
            { name: "French Curls", slug: "french-curls", items: [item("210"), item("180")] },
            { name: "Bohemian", slug: "bohemian", items: [item("200"), item("")] },
            { name: "Coming soon", slug: "soon", items: [item("")] },
        ],
    },
    { name: "Conrows", slug: "conrows", items: [], subcategories: [{ name: "Feed-in", slug: "feed-in", items: [item("80")] }] },
] as unknown as BookingCategory[];
const prices = bookingPrices(categories);
const style = { id: 1, name: "Bohemian Braids", image: "/a.jpg", styleLink: "/booking/box-braids/bohemian" };

describe("braid book prices", () => {
    it("uses the lowest booking price and skips empty ones", () => {
        expect(automaticPrice(style, prices)).toBe(200);
        expect(prices.some(entry => entry.path === "box-braids/soon")).toBe(false);
    });
    it("matches the style's own name before a link that points to another style", () => {
        expect(automaticPrice({ ...style, name: " french  curls" }, prices)).toBe(180);
    });
    it("understands links to a whole service", () => {
        expect(automaticPrice({ ...style, name: "Cornrows", styleLink: "/conrows" }, prices)).toBe(80);
        expect(automaticPrice({ ...style, name: "Cornrows", styleLink: "https://ahbraiding.com/booking/conrows/" }, prices)).toBe(80);
    });
    it("lets the price typed in admin win, and shows nothing when no price is known", () => {
        expect(braidBookPrice({ ...style, price: "$1,250" }, prices)).toBe("$1,250");
        expect(braidBookPrice({ ...style, price: "100 - 150" }, prices)).toBe("$100");
        expect(braidBookPrice({ ...style, price: " " }, prices)).toBe("$200");
        expect(braidBookPrice({ ...style, styleLink: "/gone" }, prices)).toBeNull();
    });
});

describe("braid book content", () => {
    it("falls back to the built-in book when the saved text is missing or broken", () => {
        for (const saved of [undefined, "", "{oops", "[]", '{"styles":[{"id":1}]}']) expect(parseBraidBook(saved)).toBe(DEFAULT_BRAID_BOOK);
    });
    it("keeps the saved styles and fills in missing parts", () => {
        const book = parseBraidBook(JSON.stringify({ styles: [style], cover: { title: "My book" } }));
        expect(book.styles).toEqual([style]);
        expect(book.cover.title).toBe("My book");
        expect(book.endPage.rituals.length).toBeGreaterThan(0);
    });
    it("tidies the text for the page", () => {
        const [page] = braidBookPages([{ ...style, name: "Bohemian  Braids", wearTime: "6– 8 Weeks", bestFor: ["Sleek Finish", "Polished Looks"], preserveTips: ["Refresh curls with mousse", ""] }], prices);
        expect(page).toMatchObject({ name: "Bohemian Braids", shortName: "Bohemian", lasts: "6 to 8 weeks", description: "Sleek finish, polished looks.", tips: ["Refresh curls with mousse."] });
        expect(wearTimeLabel("About a month")).toBe("About a month");
    });
    it("keeps full names when two styles would look the same", () => {
        const pages = braidBookPages([style, { ...style, id: 2, name: "Bohemian Twists" }], prices);
        expect(pages.map(page => page.shortName)).toEqual(["Bohemian Braids", "Bohemian Twists"]);
    });
    it("saves lists without empty lines and keeps every other saved value", () => {
        const book = parseBraidBook(JSON.stringify({ styles: [{ ...style, price: "210", preserveTips: ["One", "", " Two "] }], cover: { footer: "Kept" } }));
        const saved = cleanBraidBook(book);
        expect(saved.styles[0]).toMatchObject({ price: "210", preserveTips: ["One", "Two"], bestFor: [] });
        expect(saved.cover.footer).toBe("Kept");
        expect(parseBraidBook(JSON.stringify(saved))).toEqual(saved);
    });
    it("drops links that are not web pages", () => {
        const href = (styleLink: string) => braidBookPages([{ ...style, styleLink }], prices)[0].href;
        expect(href("javascript:alert(1)")).toBeNull();
        expect(href("//evil.example")).toBeNull();
        expect(href("/booking/locs/soft")).toBe("/booking/locs/soft");
    });
});
