// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ServiceList, { type ServiceCard } from "./ServiceList";

const service = (slug: string, name: string, styles: number): ServiceCard => ({
  slug, name, styles, description: `About ${name}`, photo: `/${slug}.jpg`, photoPosition: "50% 15%", price: "From $90",
});
const services = [service("box-braids", "Box Braids", 7), service("locs", "Faux Locs", 1)];

afterEach(cleanup);

it("shows a service's photo first and leaves the page only from See styles", () => {
  render(<ServiceList services={services} />);
  const picker = within(screen.getByTestId("service-picker"));
  const shown = () => [
    picker.getByRole("heading").textContent,
    picker.getByRole("img").getAttribute("alt"),
    picker.getByRole("link").getAttribute("href"),
  ];
  expect(shown()).toEqual(["Box Braids", "Box Braids hairstyle", "/booking/box-braids"]);
  expect(picker.getAllByRole("link")).toHaveLength(1);

  const locs = picker.getByRole("button", { name: /Faux Locs/ });
  fireEvent.click(locs);
  expect(shown()).toEqual(["Faux Locs", "Faux Locs hairstyle", "/booking/locs"]);
  expect(locs.getAttribute("aria-pressed")).toBe("true");
  expect(picker.getByText("About Faux Locs")).toBeTruthy();
  // The number of styles is only under the photo, not repeated in the list.
  expect(picker.getAllByText(/\d+ styles?$/).map((count) => count.textContent)).toEqual(["1 style"]);
});

it("keeps a Select link for every service in the phone list", () => {
  render(<ServiceList services={services} />);
  const links = within(screen.getByTestId("service-rows")).getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual(["/booking/box-braids", "/booking/locs"]);
});
