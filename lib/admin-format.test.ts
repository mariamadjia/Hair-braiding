import { describe, expect, it } from "vitest";
import { formatCents, formatSalonDateTime, paymentStatus, plural, statusLabel, statusTone } from "./admin-format";

describe("admin wording", () => {
  it("names known statuses and tidies unknown ones", () => {
    expect(statusLabel("NO_SHOW")).toBe("No-show");
    expect(statusTone("APPROVED")).toBe("success");
    expect(statusLabel("SOMETHING_NEW")).toBe("Something new");
    expect(paymentStatus("CAPTURED").label).toBe("Deposit paid");
    expect(paymentStatus("ODD_STATE").label).toBe("Payment: odd state");
  });
  it("shows salon times as saved, and money with cents", () => {
    expect(formatSalonDateTime("2026-12-31T09:00:00")).toBe("Thu, Dec 31, 2026, 9:00 AM CT");
    expect(formatSalonDateTime("2026-12-31T09:00:00Z")).toBe("Thu, Dec 31, 2026, 9:00 AM CT");
    expect(formatSalonDateTime(null)).toBe("—");
    expect(formatCents(125000)).toBe("$1,250.00");
    expect([plural(1, "customer"), plural(1200, "customer")]).toEqual(["1 customer", "1,200 customers"]);
  });
});
