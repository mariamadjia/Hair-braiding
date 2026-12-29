import { describe, expect, it } from "vitest";
import { formatServerTime, parseSalonTime } from "./server-time";

describe("server times", () => {
    it("shows a time saved in UTC as salon time", () => {
        expect(formatServerTime("2026-12-29T02:37:00")).toBe("Mon, Dec 28, 2026, 08:37 PM CT");
        expect(formatServerTime("2026-07-02T01:00:00.123456")).toBe("Wed, Jul 1, 2026, 08:00 PM CT");
        expect(formatServerTime(undefined)).toBe("—");
    });

    it("reads a salon time as the right moment in winter and summer", () => {
        expect(parseSalonTime("2026-12-28T20:37:00")?.toISOString()).toBe("2026-12-29T02:37:00.000Z");
        expect(parseSalonTime("2026-07-01T20:00:00")?.toISOString()).toBe("2026-07-02T01:00:00.000Z");
        expect(parseSalonTime("2026-07-01T20:00:00.123456")?.toISOString()).toBe("2026-07-02T01:00:00.123Z");
    });
});
