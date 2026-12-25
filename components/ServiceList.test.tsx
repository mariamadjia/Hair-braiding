// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ServiceList, { type ServiceCard } from "./ServiceList";

const service = (slug: string, name: string, styles: number): ServiceCard => ({
  slug, name, styles, description: "", photo: `/${slug}.jpg`, photoPosition: "50% 15%", price: "From $90",
});
const services = [service("box-braids", "Box Braids", 7), service("locs", "Faux Locs", 1)];

afterEach(cleanup);

it("starts on the first service and follows the one being pointed at or focused", () => {
  render(<ServiceList services={services} />);
  const photo = screen.getByTestId("big-photo");
  expect(photo.getAttribute("href")).toBe("/booking/box-braids");

  fireEvent.mouseEnter(screen.getByText("1 style").closest("article")!);
  expect(photo.getAttribute("href")).toBe("/booking/locs");

  fireEvent.focus(screen.getByRole("link", { name: "Select Box Braids" }));
  expect(photo.getAttribute("href")).toBe("/booking/box-braids");
});

it("links every service once for screen readers", () => {
  render(<ServiceList services={services} />);
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/booking/box-braids", "/booking/locs"]);
});
