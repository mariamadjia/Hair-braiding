import { afterEach, describe, expect, it, vi } from "vitest";
import { noticesFromAppointments } from "./NotificationBell";

afterEach(() => vi.useRealTimers());

describe("bell times", () => {
    it("treats request times as UTC and client changes as salon time", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-12-29T02:47:00Z"));
        const base = { appointmentDateTime: "2027-01-05T09:00:00", createdAt: "2026-12-29T02:37:00" };
        const [change, request] = noticesFromAppointments([
            { ...base, id: 1, status: "PENDING", paymentStatus: "AUTHORIZED", paymentAuthorizationExpiresAt: "2026-12-29T03:00:00" },
            { ...base, id: 2, status: "CANCELLED", cancelledByCustomer: true, lastSelfServiceChangeAt: "2026-12-28T20:45:00" },
        ]);
        expect(change.timestamp).toBe("2026-12-29T02:45:00.000Z");
        expect(request.timestamp).toBe("2026-12-29T02:37:00.000Z");
        expect(request.id).toBe("request-1");
    });
});
