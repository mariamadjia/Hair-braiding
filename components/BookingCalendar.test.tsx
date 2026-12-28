import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BookingCalendar from "./BookingCalendar";

vi.mock("@/lib/stripe", () => ({ getStripe: () => null }));

const slot = (date: string, hour: string) => ({ startTime: `${date}T${hour}:00:00`, isAvailable: true, availableSpots: 1 });
let requests: Array<{ appointmentDateTime: string; smsConsentAccepted: boolean }>;

beforeEach(() => {
    requests = [];
    sessionStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
        const url = String(input);
        const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
        if (url.includes("/availability/slots")) {
            const date = new URL(url, "http://x").searchParams.get("date")!;
            return reply(date.endsWith("-15") ? [slot(date, "13")] : [slot(date, "09"), slot(date, "11")]);
        }
        if (url.endsWith("/api/appointments")) {
            requests.push(JSON.parse(String(init?.body)));
            return reply({ id: requests.length, paymentToken: `token-${requests.length}` });
        }
        return reply({ clientSecret: "secret", amount: 5000 });
    }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const renderCalendar = () => {
    const onTimeSelected = vi.fn();
    render(<BookingCalendar serviceId={1} quoteToken="quote" depositAmountCents={5000} onTimeSelected={onTimeSelected} />);
    fireEvent.click(screen.getByLabelText("Next month"));
    return { onTimeSelected };
};
const pickDay = (day: number) => fireEvent.click(screen.getByRole("button", { name: new RegExp(` ${day}(,|$)`) }));
const backFromPayment = async () => {
    await screen.findByText(/Payments are temporarily unavailable/);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
};
const fillDetails = () => {
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Test" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Person" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "5550100" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Booking Policies/ }));
};

describe("BookingCalendar", () => {
    it("shows the times beside the calendar and swaps them when the day changes", async () => {
        const { onTimeSelected } = renderCalendar();
        pickDay(14);
        expect(await screen.findByLabelText("9:00 AM available")).toBeTruthy();
        expect(screen.getByLabelText("Next month")).toBeTruthy();

        pickDay(15);
        expect(await screen.findByLabelText("1:00 PM available")).toBeTruthy();
        expect(screen.queryByLabelText("9:00 AM available")).toBeNull();
        expect(onTimeSelected).toHaveBeenLastCalledWith(null);
    });

    it("keeps the full text message wording and leaves that box optional", async () => {
        renderCalendar();
        pickDay(14);
        fireEvent.click(await screen.findByLabelText("9:00 AM available"));
        const sms = screen.getByRole("checkbox", { name: /SMS/ }) as HTMLInputElement;
        expect(sms.required).toBe(false);
        expect(sms.checked).toBe(false);
        expect(sms.closest("label")!.textContent!.replace(/\s+/g, " ").trim()).toBe(
            "I agree to receive transactional SMS messages from AH Braiding about my appointments. Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out. Stopping texts does not cancel an appointment. Consent is not a condition of purchase. View our Privacy Policy and Terms & Conditions."
        );
        expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
        expect(screen.getByRole("link", { name: "Terms & Conditions" }).getAttribute("href")).toBe("/terms");
    });

    it("reuses the request for the same time and makes a new one when the time changes", async () => {
        renderCalendar();
        pickDay(14);
        fireEvent.click(await screen.findByLabelText("9:00 AM available"));
        fillDetails();
        fireEvent.click(screen.getByRole("button", { name: "Continue to payment" }));
        await backFromPayment();
        fireEvent.click(screen.getByRole("button", { name: "Continue to payment" }));
        await backFromPayment();
        expect(requests).toHaveLength(1);

        fireEvent.click(await screen.findByRole("button", { name: "Back" }));
        fireEvent.click(await screen.findByLabelText("11:00 AM available"));
        fireEvent.click(screen.getByRole("button", { name: "Continue to payment" }));
        await waitFor(() => expect(requests).toHaveLength(2));
        expect(requests[1].appointmentDateTime).toContain("T11:00");
        expect(requests[1].smsConsentAccepted).toBe(false);
    });
});
