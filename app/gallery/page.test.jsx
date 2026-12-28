import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { renderToString } from "react-dom/server";
import GalleryPage from "./GalleryPage";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/image", () => ({ default: ({ src, alt }) => <img src={src} alt={alt} /> }));
vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/FooterWrapper", () => ({ default: () => null }));

const style = (id, name, images = [`/${id}.jpg`]) => ({ id, name, slug: `style-${id}`, displayOrder: id, images });
const category = (id, name, slug, subcategories) => ({ id, name, slug, displayOrder: id, flippingImages: ["/cover.jpg"], subcategories });
const show = async (data) => {
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => data });
  render(<GalleryPage />);
  await waitFor(() => expect(screen.getAllByRole("heading", { level: 3 }).length).toBeGreaterThan(0));
};
const titles = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

beforeEach(() => window.history.replaceState(null, "", "/gallery"));
afterEach(cleanup);

test("the button counts the styles, and a newly added style raises the count", async () => {
  const styles = [style(1, "Knotless"), style(2, "Bohemian")];
  await show([category(1, "Box Braids Styles", "box-braids", styles)]);
  expect(screen.getByText("See 2 styles")).toBeVisible();
  cleanup();
  await show([category(1, "Box Braids Styles", "box-braids", [...styles, style(3, "New Style")])]);
  expect(screen.getByText("See 3 styles")).toBeVisible();
});

test("one style reads 'See style', and a style without a photo is not counted", async () => {
  await show([category(1, "Faux Locs", "locs", [style(1, "Soft"), style(2, "No photo yet", [])])]);
  expect(screen.getByText("See style")).toBeVisible();
});

test("choosing a category shows all of its styles with tidy names", async () => {
  await show([
    category(1, "Conrows", "conrows", [style(1, "Updo Ponytail"), style(2, "Flip-Over Conrows")]),
    category(2, "Twists Styles", "twists", [style(3, "Kinky Twists")]),
  ]);
  expect(titles()).toEqual(["Cornrows", "Twists"]);
  fireEvent.click(screen.getByRole("button", { name: /^Cornrows\s*2$/ }));
  expect(titles()).toEqual(["Updo Ponytail", "Flip-Over Cornrows"]);
  expect(screen.getAllByText("Book now")).toHaveLength(2);
});

const saved = [category(1, "Twists Styles", "twists", [style(1, "Kinky Twists")])];

test("the photos and names are in the page before any script runs", () => {
  const html = renderToString(<GalleryPage initialCategories={saved} />);
  expect(html).toContain("/cover.jpg");
  expect(html).toContain("See style");
  expect(html).not.toContain("Loading gallery");
});

test("a style added in admin since shows up by itself", async () => {
  const added = [...saved, category(2, "Faux Locs", "locs", [style(2, "Soft")])];
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => added });
  render(<GalleryPage initialCategories={saved} />);
  expect(titles()).toEqual(["Twists"]);
  await waitFor(() => expect(titles()).toHaveLength(2));
});

test("the gallery stays when asking again fails", async () => {
  global.fetch = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
  render(<GalleryPage initialCategories={saved} />);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(titles()).toEqual(["Twists"]);
  expect(screen.queryByRole("alert")).toBeNull();
});
