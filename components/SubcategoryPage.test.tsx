import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import SubcategoryPageClient from "@/app/booking/[slug]/[subSlug]/SubcategoryPageClient";
import type { BookingItem } from "@/lib/booking-types";
import type { BookingChoice } from "@/lib/price-table";

const push = vi.fn();
vi.mock("next/font/google", () => ({ Cormorant_Garamond: () => ({ variable: "font" }), Italiana: () => ({ variable: "font" }), Tenor_Sans: () => ({ variable: "font" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/booking/box-braids/knotless" }));

const size = (name: string, extra: Partial<BookingItem> = {}): BookingItem => ({
  id: name.length, name, price: "", description: "", pricingMode: "BY_LENGTH",
  lengthOptions: [{ id: 2, name: "Tailbone", price: "320", notes: "$50.00 deposit required" }, { id: 1, name: "Arm Pit", price: "195", notes: "$50 deposit required" }],
  ...extra,
});
const show = (items: BookingItem[], choice?: BookingChoice) => {
  const subcategory = { name: "Knotless", slug: "knotless", items };
  render(<SubcategoryPageClient category={{ name: "Box Braids Styles", slug: "box-braids", subcategories: [subcategory] } as never} subcategory={subcategory} choice={choice} />);
};
const book = (name: string) => fireEvent.click(screen.getByRole("button", { name: `Book now ${name}` }));
const checkout = () => new URLSearchParams(push.mock.calls[0][0].split("?")[1]);

beforeEach(() => {
  push.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("/api/guides")) return Response.json({ lengthGuideEnabled: true, sizeGuideEnabled: false, sizes: [] });
    if (url.includes("/add-ons")) return Response.json([{ id: 9, name: "Take down", priceCents: 4000, pricingMode: "STARTING_AT" }]);
    if (url.includes("/quote")) return Response.json({ servicePriceCents: 25000, depositCents: 5000, remainingBalanceCents: 20000 });
    throw new Error(url);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("size page", () => {
  it("links to a size's photos without showing them in the row", () => {
    show([size("Small", { sizePhotos: ["/uploads/a.jpg", "/uploads/b.jpg"] }), size("Medium")]);
    expect(screen.queryByRole("img", { name: /Small/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: /photo/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "View photos of Small" }));
    expect(screen.getByRole("img", { name: "Small Knotless, photo 1" })).toBeTruthy();
  });

  it("books a length with an add-on", async () => {
    show([size("Medium")]);
    book("Medium");
    const dialog = screen.getByRole("dialog", { name: "Medium Knotless" });
    const submit = within(dialog).getByRole("button", { name: /^Book now/ });
    expect(submit).toHaveProperty("disabled", true);

    fireEvent.click(within(dialog).getByRole("radio", { name: /Armpit/ }));
    expect(submit.textContent).toBe("Book now, $195");
    expect(within(dialog).getByRole("img", { name: "Drawing of hair at armpit length" })).toBeTruthy();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /Take down/ }));
    expect(submit.textContent).toBe("Book now, from $235");

    fireEvent.click(submit);
    expect(Object.fromEntries(checkout())).toMatchObject({ size: "Medium", length: "Arm Pit", lengthOptionId: "1", price: "195", addOns: "9" });
  });

  it("opens on the size and length tapped on the pricing page", () => {
    show([size("Small"), size("Medium")], { service: "6", option: "1" });
    const dialog = within(screen.getByRole("dialog", { name: "Medium Knotless" }));
    expect(dialog.getByRole("radio", { name: /Armpit/ })).toHaveProperty("checked", true);
    expect(dialog.getByRole("button", { name: /^Book now/ }).textContent).toBe("Book now, $195");
  });

  it("remembers a length tapped on the pricing page until a size is picked", () => {
    show([size("Small"), size("Medium")], { length: "Armpit" });
    expect(screen.queryByRole("dialog")).toBeNull();
    book("Small");
    expect(screen.getByRole("radio", { name: /Armpit/ })).toHaveProperty("checked", true);
  });

  it("ignores a size that is no longer offered", () => {
    show([size("Small")], { service: "404", option: "1" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves the drawing out when the choices aren't lengths", () => {
    show([size("4 Conrows", { lengthOptions: [{ id: 1, name: "Man Bun", price: "60" }] })]);
    book("4 Cornrows");
    expect(screen.getByRole("radio", { name: /Man Bun/ })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /Drawing/ })).toBeNull();
  });

  it("asks for a foundation and hair texture when a size needs them", () => {
    show([size("Medium", { foundationChoicesEnabled: true, knotlessPriceAdjustment: "30", hairTextures: ["Body wave", "Deep wave"] })]);
    book("Medium");
    const submit = within(screen.getByRole("dialog")).getByRole("button", { name: /^Book now/ });
    fireEvent.click(screen.getByRole("radio", { name: /Tailbone/ }));
    expect(submit).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("radio", { name: /Knotless/ }));
    fireEvent.change(screen.getByLabelText("Human hair texture"), { target: { value: "Deep wave" } });
    expect(submit.textContent).toBe("Book now, $350");
    fireEvent.click(submit);
    expect(Object.fromEntries(checkout())).toMatchObject({ foundation: "KNOTLESS", texture: "Deep wave", length: "Tailbone" });
  });

  it("confirms the price and deposit of a fixed-price service", async () => {
    show([size("Miracle Weaves", { pricingMode: "FIXED", price: "250", lengthOptions: [] })]);
    book("Miracle Weaves");
    const submit = within(screen.getByRole("dialog")).getByRole("button", { name: /^Book now/ });
    await waitFor(() => expect(submit.textContent).toBe("Book now, $250"));
    expect(screen.getByText("$50 due today, $200 later")).toBeTruthy();
    fireEvent.click(submit);
    expect(checkout().get("size")).toBe("");
  });
});
