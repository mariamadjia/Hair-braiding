import { describe, expect, it } from "vitest";
import { cardStatuses, rowStatuses } from "./appointment-status";

const now = Date.parse("2026-12-29T18:00:00Z");
const base = { status: "PENDING", paymentStatus: "AUTHORIZED", appointmentDateTime: "2026-12-30T09:00:00" };
const labels = (item: Partial<Parameters<typeof cardStatuses>[0]>, past = false, canApprove = false) => cardStatuses({ ...base, ...item }, { past, canApprove, now }).map(status => status.label);

describe("the status on a phone card", () => {
  it("shows one status for ordinary appointments", () => {
    expect(labels({}, false, true)).toEqual(["Ready for approval"]);
    expect(labels({ paymentStatus: "PENDING" })).toEqual(["Waiting for deposit"]);
    expect(labels({ status: "APPROVED", paymentStatus: "CAPTURED" })).toEqual(["Approved"]);
    expect(labels({ status: "APPROVED", paymentStatus: "CAPTURED" }, true)).toEqual(["Ready for checkout"]);
    expect(labels({ approvedAt: "2026-12-29T17:59:00" })).toEqual(["Taking deposit"]);
    expect(labels({ status: "CANCELLED", cancelledByCustomer: true })).toEqual(["Cancelled by customer"]);
    expect(labels({}, true)).toEqual(["Date has passed"]);
  });
  it("warns when the deposit hold is about to end", () => {
    expect(labels({ paymentAuthorizationExpiresAt: "2027-01-03T14:00:00" }, false, true)).toEqual(["Ready for approval"]);
    expect(labels({ paymentAuthorizationExpiresAt: "2026-12-30T10:00:00" }, false, true)).toEqual(["Deposit hold ends soon"]);
    expect(labels({ paymentAuthorizationExpiresAt: "2026-12-29T10:00:00" }, false, true)).toEqual(["Deposit hold has ended"]);
  });
  it("never hides a problem behind the next step", () => {
    expect(labels({ paymentStatus: "CAPTURE_FAILED" })).toEqual(["Deposit payment failed"]);
    expect(labels({ notificationStatus: "EMAIL_FAILED" }, false, true)).toEqual(["Message not delivered", "Ready for approval"]);
    expect(labels({ status: "APPROVED", paymentStatus: "CAPTURED", notificationStatus: "EMAIL_FAILED" }, true)).toEqual(["Message not delivered", "Ready for checkout"]);
    expect(labels({ status: "NO_SHOW", noShowFee: { paymentStatus: "FAILED" } }, true)).toEqual(["No-show fee not paid"]);
  });
});

describe("the status in the computer list", () => {
  const row = (item: Partial<Parameters<typeof rowStatuses>[0]>, past = false, canApprove = false) => rowStatuses({ ...base, ...item }, { past, canApprove, now }).map(status => status.label);
  it("stays quiet when the button says it all", () => {
    expect(row({}, false, true)).toEqual([]);
    expect(row({ status: "APPROVED", paymentStatus: "CAPTURED" })).toEqual([]);
    expect(row({ status: "APPROVED", paymentStatus: "CAPTURED" }, true)).toEqual([]);
  });
  it("still shows problems and what is being waited for", () => {
    expect(row({ paymentStatus: "PENDING" })).toEqual(["Waiting for deposit"]);
    expect(row({ paymentAuthorizationExpiresAt: "2026-12-30T10:00:00" }, false, true)).toEqual(["Deposit hold ends soon"]);
    expect(row({ notificationStatus: "EMAIL_FAILED" }, false, true)).toEqual(["Message not delivered"]);
    expect(row({ status: "CANCELLED", cancelledByCustomer: true })).toEqual(["Cancelled by customer"]);
    expect(row({ status: "COMPLETED", paymentStatus: "CAPTURED" })).toEqual(["Completed"]);
  });
});
