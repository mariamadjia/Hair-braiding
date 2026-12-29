import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import BlockTimeModal from "./BlockTimeModal";

const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });
const setup = async (check: () => unknown) => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith("/block-time/check")) { calls.push("check"); return check(); }
    if (options?.method === "POST") { calls.push("block"); return reply({}); }
    return reply([]);
  }));
  render(<BlockTimeModal />);
  fireEvent.click(await screen.findByRole("button", { name: "Block Full Day" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Block" }));
  return calls;
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("names the booked client and only blocks after the owner says so", async () => {
  const calls = await setup(() => reply([{ appointmentId: 1, customerName: "Keisha Brown", startDateTime: "2027-01-09T11:00:00" }]));
  expect(await screen.findByText("Keisha Brown")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("Jan 9, 2027, 11:00 AM");
  expect(calls).toEqual(["check"]);
  fireEvent.click(screen.getByRole("button", { name: "Block anyway" }));
  await waitFor(() => expect(calls).toEqual(["check", "block"]));
});

it("blocks straight away when nobody is booked", async () => {
  const calls = await setup(() => reply([]));
  await waitFor(() => expect(calls).toEqual(["check", "block"]));
});

it("does not stay silent when bookings could not be checked", async () => {
  const calls = await setup(() => reply({}, false));
  expect(await screen.findByText(/couldn’t check/)).toBeTruthy();
  expect(calls).toEqual(["check"]);
});
