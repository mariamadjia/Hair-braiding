import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OwnerAppointmentModal from "./OwnerAppointmentModal";

vi.mock("./ManageAvailabilityPicker", () => ({ default: ({ onConfirm }: { onConfirm: (slot: { startTime: string }) => void }) => <button onClick={() => onConfirm({ startTime: "2027-02-01T10:00:00" })}>Pick time</button> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("needs an email before sending a payment link", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => url.includes("/quote")
        ? { quoteToken: "q", servicePriceCents: 20000, depositCents: 5000, remainingBalanceCents: 15000, addOns: [] }
        : url.includes("/add-ons") ? [] : [{ id: 1, name: "Braids", items: [{ id: 2, name: "Box Braids", pricingMode: "FIXED", price: "$200" }] }] })));
    render(<OwnerAppointmentModal onClose={() => {}} onCreated={() => {}} />);
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "Kelly" } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: "Jones" } });
    fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: "2105550100" } });
    fireEvent.click(screen.getByText("Next: service"));
    fireEvent.click(await screen.findByText("Braids"));
    fireEvent.click(await screen.findByText("Box Braids"));
    await waitFor(() => expect(screen.getByText("Next: date and time")).not.toBeDisabled());
    fireEvent.click(screen.getByText("Next: date and time"));
    fireEvent.click(screen.getByText("Pick time"));

    expect(screen.getByText("Create and send payment link")).toBeDisabled();
    expect(screen.getByText(/Add the customer’s email in step 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByText("Create and send confirmation")).not.toBeDisabled();
    expect(screen.queryByText(/Add the customer’s email in step 1/)).toBeNull();
});
