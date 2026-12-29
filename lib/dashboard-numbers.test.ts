import { describe, expect, it } from "vitest";
import { capturedDeposit, depositsCapturedBetween } from "./dashboard-numbers";

const booking = (id: number, extra = {}) => ({
    id, appointmentDateTime: "2026-12-26T09:00:00", paymentStatus: "CAPTURED", depositAmount: 5000, ...extra,
});

describe("deposits captured", () => {
    it("counts deposits by the day they were taken, not the appointment day", () => {
        const items = [
            booking(1, { appointmentDateTime: "2027-01-22T09:00:00", paymentCapturedAt: "2026-12-27T18:00:00" }),
            booking(2, { paymentCapturedAt: "2026-12-01T18:00:00" }),
        ];
        expect(depositsCapturedBetween(items, "2026-12-22", "2026-12-28")).toBe(50);
    });

    it("leaves out later appointments and never counts a booking twice", () => {
        const items = [booking(1), booking(1), booking(2, { appointmentDateTime: "2027-01-22T09:00:00" })];
        expect(depositsCapturedBetween(items, "2026-12-22", "2026-12-28")).toBe(50);
    });

    it("uses the salon day for a deposit taken late in the evening", () => {
        const items = [booking(1, { paymentCapturedAt: "2026-12-29T03:00:00" })];
        expect(depositsCapturedBetween(items, "2026-12-28", "2026-12-28")).toBe(50);
    });

    it("does not count a completed visit whose deposit was never taken", () => {
        expect(capturedDeposit(booking(1, { paymentStatus: "NOT_REQUIRED" }))).toBe(0);
    });
});
