import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import StylePhotoViewer from "./StylePhotoViewer";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/image", () => ({ default: ({ src, alt }) => <img src={src} alt={alt} /> }));
afterEach(cleanup);

const show = (props) => render(<StylePhotoViewer name="Knotless" groupName="Box Braids" images={["/a.jpg", "/b.jpg"]} details={{ description: "Flat roots.", facts: [{ label: "Price", value: "$100 to $520" }] }} bookingLink="/booking/box-braids/knotless" backLabel="Back to Box Braids" onClose={vi.fn()} {...props} />);

test("moves through the photos, shows the details and books the style", () => {
  const onClose = vi.fn();
  show({ onClose });
  expect(screen.getAllByText("$100 to $520").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText("Next photo"));
  expect(screen.getByText("Photo 2 of 2")).toBeVisible();
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(screen.getByText("Photo 1 of 2")).toBeVisible();
  fireEvent.click(screen.getAllByText("Book this style")[0]);
  expect(push).toHaveBeenCalledWith("/booking/box-braids/knotless");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(onClose).toHaveBeenCalled();
});

test("still works with one photo and no details", () => {
  show({ images: ["/a.jpg"], details: undefined });
  expect(screen.queryByLabelText("Next photo")).toBeNull();
  expect(screen.getAllByText("Book this style").length).toBeGreaterThan(0);
});
