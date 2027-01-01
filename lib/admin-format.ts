/** One way to write statuses, money and dates across the admin. */

export type Tone = "neutral" | "success" | "warning" | "error" | "info";

/** "NO_SHOW" → "No show" */
export const humanize = (value: string) => {
  const words = value.replaceAll("_", " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const STATUSES: Record<string, [string, Tone]> = {
  PENDING: ["Pending", "warning"],
  APPROVED: ["Approved", "success"],
  APPROVAL_PENDING_CAPTURE: ["Approval processing", "info"],
  COMPLETED: ["Completed", "info"],
  DENIED: ["Denied", "error"],
  CANCELLED: ["Cancelled", "neutral"],
  NO_SHOW: ["No-show", "error"],
  READY_FOR_APPROVAL: ["Ready for approval", "warning"],
  AWAITING_PAYMENT: ["Awaiting payment", "warning"],
  CAPTURE_PROCESSING: ["Taking deposit", "info"],
  PAYMENT_ISSUE: ["Payment issue", "error"],
  NOTIFICATION_ISSUE: ["Message not delivered", "error"],
  SENT: ["Sent", "success"],
  DELIVERED: ["Delivered", "success"],
  UNCONFIRMED: ["Sent, not confirmed", "info"],
  FAILED: ["Failed", "error"],
  PROCESSING: ["Processing", "info"],
};

export const statusLabel = (status: string) => STATUSES[status]?.[0] ?? humanize(status);
export const statusTone = (status: string): Tone => STATUSES[status]?.[1] ?? "neutral";

const PAYMENTS: Record<string, [string, Tone]> = {
  PENDING: ["Deposit not paid", "warning"],
  AUTHORIZED: ["Deposit on hold", "info"],
  CAPTURED: ["Deposit paid", "success"],
  NOT_REQUIRED: ["No deposit needed", "neutral"],
  CANCELLED: ["Deposit hold released", "neutral"],
  CAPTURE_FAILED: ["Deposit payment failed", "error"],
  CANCELLATION_FAILED: ["Deposit release failed", "error"],
  FAILED: ["Payment failed", "error"],
};

export const paymentStatus = (status: string) => {
  const [label, tone] = PAYMENTS[status] ?? [`Payment: ${humanize(status).toLowerCase()}`, "neutral" as Tone];
  return { label, tone };
};

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** Money paid, owed or charged: always with cents, "$1,250.00". */
export const formatMoney = (amount: number) => dollars.format(amount);
export const formatCents = (cents: number) => dollars.format(cents / 100);
/** Totals and menu prices, where cents would only be noise: "$1,250". */
export const formatWholeCents = (cents: number) => wholeDollars.format(cents / 100);

/** Salon times arrive without a zone and are already Chicago time, so they are shown exactly as saved. */
const salon = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(`${value.replace(/Z$/, "")}${value.includes("T") ? "" : "T00:00:00"}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};
const show = (value: string | null | undefined, options: Intl.DateTimeFormatOptions) => salon(value)?.toLocaleString("en-US", { ...options, timeZone: "UTC" }) ?? "—";

/** Opens a text to this number. */
export const smsLink = (phone: string) => `sms:${phone.replace(/[^+\d]/g, "")}`;

/** Today at the salon, written like the start of a salon time: "2026-12-31". */
export const salonToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

/** The time at the salon right now, written like a salon time: "2026-12-31T09:00". */
export const salonNow = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" }).replace(" ", "T");

/** "Dec 31, 2026" */
export const formatSalonDate = (value?: string | null) => show(value, { month: "short", day: "numeric", year: "numeric" });
/** "9:00 AM" */
export const formatSalonTime = (value?: string | null) => show(value, { hour: "numeric", minute: "2-digit" });
/** "Thu, Dec 31, 2026, 9:00 AM CT", the same form formatServerTime uses. */
export const formatSalonDateTime = (value?: string | null) => salon(value) ? `${show(value, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} CT` : "—";

/** "Updated 1:15 AM" for the small print under a page title. */
export const updatedAt = (date: Date | null) => date ? `Updated ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : undefined;
export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
