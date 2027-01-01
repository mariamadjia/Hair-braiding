import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import NotificationAdmin from "./NotificationAdmin";

const text = (id: number, status: string, lastError?: string) => ({ id, appointmentId: id, customerId: 1, customerName: "Kelly Jones", appointmentDateTime: "2027-01-03T14:00:00", channel: "SMS", recipient: "2105550100", body: `Text ${id}`, status, attempts: 1, lastError, createdAt: "2027-01-01T10:00:00", updatedAt: "2027-01-01T10:00:00" });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("tells apart texts that arrived, were lost, or are not confirmed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => url.includes("system-status")
        ? { application: "AVAILABLE", database: "AVAILABLE", stripe: true, email: true, sms: true, pendingNotifications: 0, failedNotifications: 1 }
        : { content: [text(1, "FAILED", "The phone company blocked it as spam."), text(2, "SENT"), text(3, "DELIVERED")], totalElements: 3, totalPages: 1, number: 0 } })));
    render(<NotificationAdmin />);
    fireEvent.click(await screen.findByText("View messages"));
    const dialog = within(await screen.findByRole("dialog"));

    expect(dialog.getByText(/This message was not delivered. The phone company blocked it as spam./)).toBeInTheDocument();
    expect(dialog.getByText("Send again")).toBeInTheDocument();

    fireEvent.click(dialog.getAllByText("Text 2")[0]);
    expect(dialog.getByText("The phone company has not confirmed that this text arrived.")).toBeInTheDocument();
    expect(dialog.queryByText("Send again")).toBeNull();

    fireEvent.click(dialog.getAllByText("Text 3")[0]);
    expect(dialog.getAllByText("Delivered").length).toBe(2);
    expect(dialog.queryByText("Send again")).toBeNull();
});
