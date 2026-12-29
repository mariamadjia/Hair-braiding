/**
 * Two kinds of times come from the backend, both without a time zone:
 * - moments recorded by the server (createdAt, updatedAt, paymentCapturedAt…) are in UTC;
 * - salon times (appointments, link expiry, customer changes) are already in Chicago time.
 * Only use these helpers for the first kind.
 */
export const parseServerTime = (value?: string | null) => {
    if (!value) return null;
    const instant = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);
    return Number.isNaN(instant.getTime()) ? null : instant;
};

export const formatServerTime = (value?: string | null) => {
    const instant = parseServerTime(value);
    return instant ? `${instant.toLocaleString("en-US", {
        weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
        timeZone: "America/Chicago",
    })} CT` : "—";
};

/** A salon (Chicago) time as a real moment, so it can be compared with now. */
export const parseSalonTime = (value?: string | null) => {
    if (!value) return null;
    if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return parseServerTime(value);
    const guess = parseServerTime(value);
    if (!guess) return null;
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    const offsetAt = (date: Date) => {
        const values = Object.fromEntries(parts.formatToParts(date).map((part) => [part.type, Number(part.value)]));
        return Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second)
            - Math.floor(date.getTime() / 1000) * 1000;
    };
    const first = new Date(guess.getTime() - offsetAt(guess));
    return new Date(guess.getTime() - offsetAt(first));
};
