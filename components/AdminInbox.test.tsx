import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AdminInbox from "./AdminInbox";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString().slice(0, 19);
const chat = { id: 1, customerName: "Tanya Brooks", customerEmail: "tanya@example.com", customerPhone: "(555) 010-0142", message: "Any openings Saturday?", createdAt: ago(0), read: false };
const answered = { id: 2, customerName: "Renee Carter", customerEmail: "renee@example.com", customerPhone: "(555) 010-0190", message: "Thank you!", createdAt: ago(24), read: true };
const application = { id: 1, firstName: "Awa", lastName: "Diallo", email: "awa@example.com", phone: "(555) 010-0178", yearsOfExperience: "5 years", specialties: "Knotless", availability: "Weekends", status: "NEW", read: true, createdAt: ago(24), photos: [] };
const waiting = { id: 1, name: "Kim Porter", email: "kim@example.com", phone: "(555) 010-0116", className: "Beginner Knotless", status: "CONTACTED", read: false, createdAt: ago(24 * 30) };

const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const data = init?.method === "PATCH" ? { ...(url.includes("waitlist") ? waiting : application), ...body }
        : url.includes("chat") ? [chat, answered] : url.includes("applications") ? [application] : [waiting];
    return { ok: true, json: async () => data };
});
const row = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); fetchMock.mockClear(); });

describe("admin inbox", () => {
    it("groups items by day", async () => {
        render(<AdminInbox />);
        expect(within(await screen.findByRole("region", { name: "Today" })).getByText("Tanya Brooks")).toBeVisible();
        expect(within(screen.getByRole("region", { name: "Yesterday" })).getByText("Braider application")).toBeVisible();
        expect(within(screen.getByRole("region", { name: "Earlier" })).getByText("Class waitlist")).toBeVisible();
    });

    it("searches phone numbers however they are typed", async () => {
        render(<AdminInbox />);
        const search = await screen.findByRole("searchbox");
        fireEvent.change(search, { target: { value: "5550100116" } });
        expect(row("Kim Porter")).toBeVisible();
        expect(screen.queryByText("Tanya Brooks")).toBeNull();
        fireEvent.change(search, { target: { value: "nobody" } });
        expect(screen.getByText("Nothing matches your search")).toBeVisible();
    });

    it("keeps the open message in the Unread list after it is marked read", async () => {
        const onUnread = vi.fn();
        render(<AdminInbox onUnreadCountChange={onUnread} />);
        fireEvent.click(await screen.findByRole("tab", { name: /Unread/ }));
        expect(screen.queryByText("Awa Diallo")).toBeNull();
        fireEvent.click(row("Tanya Brooks"));
        await waitFor(() => expect(onUnread).toHaveBeenLastCalledWith(1));
        expect(row("Tanya Brooks")).toBeVisible();
    });

    it("puts the reply in the email and text links and keeps it for that person", async () => {
        render(<AdminInbox />);
        fireEvent.change(await screen.findByLabelText(/^Reply/), { target: { value: "Yes & 2pm?\nSee you" } });
        expect(screen.getByRole("link", { name: "Open in email" })).toHaveAttribute("href", "mailto:tanya@example.com?subject=Your%20message%20to%20AH%20Braiding&body=Yes%20%26%202pm%3F%0D%0ASee%20you");
        expect(screen.getByRole("link", { name: "Open in texts" })).toHaveAttribute("href", "sms:5550100142?&body=Yes%20%26%202pm%3F%0ASee%20you");
        fireEvent.click(row("Renee Carter"));
        expect(screen.getByLabelText(/^Reply/)).toHaveValue("");
        fireEvent.click(row("Tanya Brooks"));
        expect(screen.getByLabelText(/^Reply/)).toHaveValue("Yes & 2pm?\nSee you");
    });

    it("shows an application without a status, private notes or a reply box", async () => {
        render(<AdminInbox />);
        fireEvent.click(await screen.findByRole("button", { name: /Awa Diallo/ }));
        expect(screen.getAllByRole("term").map((label) => label.textContent)).toEqual(["First name", "Last name", "Email", "Phone", "Years of braiding experience", "Specialties", "Availability", "Photos of their work"]);
        expect(screen.getByText("Weekends")).toBeVisible();
        expect(screen.queryByText("Status")).toBeNull();
        expect(screen.queryByText("Save notes")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:awa@example.com?subject=Your%20application%20to%20AH%20Braiding");
        expect(screen.getByRole("link", { name: "Text" })).toHaveAttribute("href", "sms:5550100178");
        expect(screen.getByRole("link", { name: "Call" })).toBeVisible();
    });

    it("shows a waitlist request without a status, private notes or a reply box", async () => {
        render(<AdminInbox />);
        fireEvent.click(await screen.findByRole("button", { name: /Kim Porter/ }));
        expect(screen.getAllByRole("term").map((label) => label.textContent)).toEqual(["Name", "Phone", "Email", "Class"]);
        expect(screen.queryByText("Status")).toBeNull();
        expect(screen.queryByText("Save notes")).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:kim@example.com?subject=Your%20AH%20Braiding%20class%20request");
        await waitFor(() => expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({ read: true }));
    });
});
