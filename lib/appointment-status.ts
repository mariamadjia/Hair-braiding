/** The one status shown for an appointment. Problems come first, because they need someone to act. */
type StatusFields = { status: string; paymentStatus?: string; notificationStatus?: string; approvedAt?: string; appointmentDateTime: string; noShowFee?: { paymentStatus: string } };

const UNPAID_FEE = ["UNPAID", "PROCESSING", "FAILED"];
export const hasNotificationIssue = (item: StatusFields) => Boolean(item.notificationStatus?.includes("FAILED"));
export const hasPaymentIssue = (item: StatusFields) => Boolean(item.paymentStatus?.includes("FAILED")) || UNPAID_FEE.includes(item.noShowFee?.paymentStatus || "");

export function appointmentStatus(item: StatusFields, isPast = false): string {
  if (hasNotificationIssue(item)) return "NOTIFICATION_ISSUE";
  if (hasPaymentIssue(item)) return "PAYMENT_ISSUE";
  if (item.status !== "PENDING") return item.status;
  if (item.approvedAt) return "CAPTURE_PROCESSING";
  if (!["AUTHORIZED", "CAPTURED", "NOT_REQUIRED"].includes(item.paymentStatus || "")) return "AWAITING_PAYMENT";
  return isPast ? "PENDING" : "READY_FOR_APPROVAL";
}
