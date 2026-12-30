import { paymentStatus, statusLabel, statusTone, type Tone } from "./admin-format";
import { parseServerTime } from "./server-time";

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

type CardFields = StatusFields & { cancelledByCustomer?: boolean; paymentAuthorizationExpiresAt?: string };

/**
 * What an appointment says in the list on a phone: normally one thing, the most urgent.
 * When something went wrong but the list still offers Approve or Checkout, it says both.
 */
export function cardStatuses(item: CardFields, { past, canApprove, now = Date.now() }: { past: boolean; canApprove: boolean; now?: number }): { label: string; tone: Tone }[] {
  const problems: { label: string; tone: Tone }[] = [];
  if (hasNotificationIssue(item)) problems.push({ label: statusLabel("NOTIFICATION_ISSUE"), tone: "error" });
  if (item.paymentStatus?.includes("FAILED")) problems.push(paymentStatus(item.paymentStatus));
  if (UNPAID_FEE.includes(item.noShowFee?.paymentStatus || "") && item.status === "NO_SHOW") problems.push({ label: "No-show fee not paid", tone: "error" });

  if (item.status === "APPROVED" && past) return [...problems, { label: "Ready for checkout", tone: "info" }];
  if (canApprove) {
    const holdEnds = item.paymentStatus === "AUTHORIZED" ? parseServerTime(item.paymentAuthorizationExpiresAt)?.getTime() : undefined;
    if (holdEnds !== undefined && holdEnds - now < 24 * 3_600_000) return [...problems, { label: holdEnds <= now ? "Deposit hold has ended" : "Deposit hold ends soon", tone: "error" }];
    return [...problems, { label: statusLabel("READY_FOR_APPROVAL"), tone: "warning" }];
  }
  if (problems.length) return problems;
  if (item.status === "PENDING" && past && !item.approvedAt) return [{ label: "Date has passed", tone: "error" }];
  if (item.cancelledByCustomer) return [{ label: "Cancelled by customer", tone: "neutral" }];
  const status = appointmentStatus(item, past);
  return [{ label: status === "AWAITING_PAYMENT" ? "Waiting for deposit" : statusLabel(status), tone: statusTone(status) }];
}

/** The computer list only speaks up when there is something to know: its Approve and Checkout buttons already say the rest. */
export const rowStatuses: typeof cardStatuses = (item, options) =>
  cardStatuses(item, options).filter(({ label }) => !["Ready for checkout", statusLabel("READY_FOR_APPROVAL"), statusLabel("APPROVED")].includes(label));
