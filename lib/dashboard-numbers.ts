import { parseServerTime } from "./server-time";

type Booking = {
    id: number;
    appointmentDateTime: string;
    paymentStatus?: string;
    paymentCapturedAt?: string;
    amountCaptured?: number;
    depositAmount?: number;
};

const salonDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
});

/** Deposit actually taken for a booking, in dollars. */
export const capturedDeposit = (item: Booking) =>
    item.paymentStatus === "CAPTURED" || item.paymentStatus === "SUCCEEDED"
        ? (item.amountCaptured ?? item.depositAmount ?? 0) / 100
        : 0;

/** Salon day the deposit was taken; older bookings without that record use the appointment day. */
export const capturedDay = (item: Booking) => {
    const captured = parseServerTime(item.paymentCapturedAt);
    return captured ? salonDay.format(captured) : item.appointmentDateTime.slice(0, 10);
};

/** Total deposits taken from one salon day to another, both included. The same booking is only counted once. */
export const depositsCapturedBetween = (items: Booking[], from: string, to: string) =>
    Array.from(new Map(items.map((item) => [item.id, item])).values())
        .filter((item) => capturedDay(item) >= from && capturedDay(item) <= to)
        .reduce((sum, item) => sum + capturedDeposit(item), 0);
