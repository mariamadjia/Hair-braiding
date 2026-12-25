// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PriceList, { type PriceStyle } from "./PriceList";

// The test runner can't read the site's CSS setup, and these tests don't need it.
vi.mock("./pricing.module.css", () => ({ default: {} }));

const style = (key: string, name: string): PriceStyle => ({
    key, name, photo: `/${key}.jpg`, photoPosition: "50% 7%", price: "$100 – $200", href: `/booking/service/${key}`, searchText: name.toLowerCase(),
    table: { heading: "Length", columns: ["Jumbo", "Small"], rows: [{ label: "Waist", choice: { length: "Waist" }, prices: [{ price: "$100", choice: { service: "1", option: "2" } }, null] }] },
});
const sections = [
    { slug: "box-braids", name: "Box Braids", styles: [style("knotless", "Knotless"), style("bora", "Bora Bora")] },
    { slug: "twists", name: "Twists", styles: [style("spring", "Spring Twists")] },
];

beforeEach(() => {
    window.scrollBy = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
});
afterEach(cleanup);

const opened = () => screen.getAllByRole("button").filter(button => button.getAttribute("aria-expanded") === "true").map(button => button.querySelector("span span")?.textContent);

it("opens one style at a time with its photo, prices and booking link", () => {
    render(<PriceList sections={sections} />);
    expect(opened()).toEqual(["Knotless"]);

    fireEvent.click(screen.getByRole("button", { name: /Bora Bora/ }));
    expect(opened()).toEqual(["Bora Bora"]);
    expect(within(screen.getByTestId("style-photo")).getByAltText("Bora Bora hairstyle")).toBeTruthy();
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.getAllByRole("cell").map(cell => cell.textContent)).toEqual(["$100", "–Not offered"]);
    expect(screen.getByRole("link", { name: /Book now/ }).getAttribute("href")).toBe("/booking/service/bora");

    expect(screen.getByRole("link", { name: "Book Bora Bora, Waist, Jumbo, $100" }).getAttribute("href")).toBe("/booking/service/bora?service=1&option=2");
    expect(within(screen.getByRole("table")).getByRole("link", { name: "Waist" }).getAttribute("href")).toBe("/booking/service/bora?length=Waist");

    fireEvent.click(screen.getByRole("button", { name: /Bora Bora/ }));
    expect(opened()).toEqual([]);
});

it("starts closed on phones and shows one size at a time", () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    render(<PriceList sections={sections} />);
    expect(opened()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /Bora Bora/ }));
    const picker = within(screen.getAllByTestId("size-picker").find(element => !element.closest("[hidden]"))!);
    expect(picker.getByRole("link").getAttribute("href")).toBe("/booking/service/bora?service=1&option=2");
    fireEvent.click(picker.getByRole("button", { name: "Small" }));
    expect(picker.getByRole("button", { name: "Small" }).getAttribute("aria-pressed")).toBe("true");
    expect(picker.queryByRole("link")).toBeNull();
});

it("keeps only the services and styles that match the search", () => {
    render(<PriceList sections={sections} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "spring" } });
    expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual(["Twists"]);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByRole("status").textContent).toBe("No styles match “zzz”.");
});
