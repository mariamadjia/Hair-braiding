"use client";

import { useCallback, useEffect, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { AdminAlert, AdminButton, AdminDialog, AdminField, AdminLoadError, AdminLoading, AdminMenu, AdminMenuItem, AdminSegmented, AdminSums, RequiredMark, RequiredNote, confirmAction } from "@/components/admin/AdminUI";
import { formatCents as money, formatSalonDateTime, statusLabel } from "@/lib/admin-format";
import { braiderToSend, toCents, type BraiderAnswer } from "@/lib/checkout";
import { formatServerTime } from "@/lib/server-time";
import { API_BASE_URL } from "@/lib/config/api";
import { cn } from "@/lib/utils";
import { getAuthToken } from "@/lib/utils/auth";
import { choiceOf, doneBy, loadBraiders, type Braider } from "./AppointmentEmployee";

type Transaction = { id: number; type: "PAYMENT" | "REFUND"; paymentMethod: string; amountCents: number };
type Checkout = {
  appointmentId: number; customerName: string; customerEmail?: string; customerPhone: string; serviceName?: string;
  appointmentDateTime: string; appointmentStatus: string; serviceTotalCents: number; depositCreditCents: number;
  originalServiceTotalCents: number; priceAdjustmentCents: number; priceAdjustmentReason?: string; priceAdjustedAt?: string; priceAdjustedBy?: string;
  tipCents: number; amountPaidCents: number; amountRefundedCents: number; balanceDueCents: number;
  checkoutStatus: string; bookingSource?: "CUSTOMER" | "OWNER"; depositPolicyVersion?: string;
  depositPolicyAcceptedAt?: string; bookingPolicySnapshot?: string; offSessionConsentPolicyVersion?: string; offSessionConsentAt?: string;
  assignedStaffId?: number | null; braiderName?: string | null; braiderPayCents?: number | null;
  transactions: Transaction[];
};
type PaymentMethod = "CASH" | "ZELLE" | "CASH_APP" | "OTHER";
type View = "CHECKOUT" | "REFUND" | "POLICY";

const METHODS: PaymentMethod[] = ["CASH", "ZELLE", "CASH_APP", "OTHER"];
const methodName = (method: string) => method === "CASH_APP" ? "Cash App" : statusLabel(method);
const short = (cents: number) => money(cents).replace(/\.00$/, "");
const digits = (value: string) => value.replace(/[^0-9.]/g, "");
const headers = () => { const token = getAuthToken(); return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }; };
const call = async (path: string, method = "GET", body?: unknown): Promise<Checkout> => {
  const response = await fetch(`${API_BASE_URL}${path}`, { method, headers: headers(), cache: "no-store", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || result.message || "That did not work. Try again.");
  return result;
};

/** Takes the payment for a finished visit, and shows it again later. */
export default function AppointmentCheckoutDialog({ appointmentId, onClose, onChanged, onNoShow, onCancel }: {
  appointmentId: number; onClose: () => void; onChanged: () => Promise<void> | void;
  onNoShow: () => void; onCancel: () => void;
}) {
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [braiders, setBraiders] = useState<Braider[] | null>(null);
  const [view, setView] = useState<View>("CHECKOUT");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [tip, setTip] = useState("");
  const [receiptEmail, setReceiptEmail] = useState(false);
  const [receiptSms, setReceiptSms] = useState(false);
  const [braider, setBraider] = useState<BraiderAnswer>({ choice: "", name: "", pay: "" });
  const [choosing, setChoosing] = useState(false);
  const [checked, setChecked] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [changingPrice, setChangingPrice] = useState(false);
  const [adjustmentDirection, setAdjustmentDirection] = useState<"INCREASE" | "DECREASE">("INCREASE");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [loaded, people] = await Promise.all([call(`/api/checkouts/${appointmentId}`), loadBraiders().catch(() => null)]);
      setCheckout(loaded); setBraiders(people);
      const chosen = choiceOf(loaded);
      setBraider({ choice: chosen, name: "", pay: "" }); setChoosing(!chosen);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The checkout could not be loaded. Try again."); }
    finally { setLoading(false); }
  }, [appointmentId]);
  useEffect(() => { void load(); }, [load]);

  /** Runs one change and shows what went wrong, if anything did. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice("");
    try { await work(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "That did not work. Try again."); }
    finally { setBusy(false); }
  };

  const open = checkout?.appointmentStatus === "APPROVED";
  const tipCents = toCents(tip || "0");
  const total = (checkout?.balanceDueCents ?? 0) + (tipCents ?? 0);
  const answer = braiderToSend(braider);
  const problems = checked ? answer.problems : {};
  const refundable = checkout ? checkout.amountPaidCents - checkout.amountRefundedCents : 0;
  const adjustmentCents = toCents(adjustmentAmount);

  /** The hair cannot be checked out before saying who braided it and what they were paid. */
  const braiderReady = () => {
    setChecked(true);
    if (!answer.problems.who && !answer.problems.pay) return true;
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"] [aria-invalid="true"]')?.focus());
    return false;
  };
  const complete = async () => {
    await call(`/api/appointments/${appointmentId}/complete`, "PUT", { braider: answer.braider });
    setCheckout(await call(`/api/checkouts/${appointmentId}`));
    setNotice("Appointment completed.");
    await onChanged();
  };
  const finish = () => {
    const ready = braiderReady();
    if (tipCents === null) return setError("Enter a valid tip.");
    if (!ready) return;
    void run(async () => {
      // With nothing to collect there is no payment to record.
      if (total === 0) return complete();
      setCheckout(await call(`/api/checkouts/${appointmentId}/external-payment`, "POST", { paymentMethod: method, tipCents, receiptEmail, receiptSms, braider: answer.braider }));
      if (receiptEmail || receiptSms) setNotice("The receipt is on its way.");
      await onChanged();
    });
  };
  const completeOnly = async () => {
    if (!braiderReady()) return;
    if (await confirmAction({ title: "Mark as completed only?", description: "The appointment counts as paid, but how the customer paid and any tip are not saved.", confirmLabel: "Mark as completed" })) void run(complete);
  };
  const savePrice = () => {
    if (!adjustmentCents || !adjustmentReason.trim()) return setError("Enter the amount and a reason.");
    void run(async () => {
      setCheckout(await call(`/api/checkouts/${appointmentId}/price-adjustment`, "PATCH", { adjustmentCents: adjustmentDirection === "DECREASE" ? -adjustmentCents : adjustmentCents, reason: adjustmentReason.trim() }));
      setChangingPrice(false);
      await onChanged();
    });
  };
  const sendReceipt = () => run(async () => {
    setCheckout(await call(`/api/checkouts/${appointmentId}/receipt`, "POST", { email: true, sms: true }));
    setNotice("The receipt is being sent by email and text.");
  });
  const saveRefund = () => {
    const amountCents = toCents(refundAmount);
    if (!amountCents || !refundReason.trim()) return setError("Enter the refund amount and a reason.");
    void run(async () => {
      setCheckout(await call(`/api/checkouts/${appointmentId}/refunds`, "POST", { amountCents, reason: refundReason.trim(), externalReference: null }));
      setView("CHECKOUT"); setNotice("Refund recorded. The receipt is on its way.");
      await onChanged();
    });
  };
  const openPrice = () => {
    if (!checkout) return;
    setAdjustmentDirection(checkout.priceAdjustmentCents < 0 ? "DECREASE" : "INCREASE");
    setAdjustmentAmount(checkout.priceAdjustmentCents ? (Math.abs(checkout.priceAdjustmentCents) / 100).toFixed(2) : "");
    setAdjustmentReason(checkout.priceAdjustmentReason || "");
    setError(""); setView("CHECKOUT"); setChangingPrice(true);
  };
  const back = () => { setView("CHECKOUT"); setError(""); };

  const submit = view === "REFUND" ? saveRefund : view === "CHECKOUT" && open ? (changingPrice ? savePrice : finish) : undefined;
  const backButton = <AdminButton type="button" disabled={busy} onClick={back}><ChevronLeft />Back</AdminButton>;
  const footer = !checkout || loading ? undefined
    : view === "POLICY" ? backButton
    : view === "REFUND" ? <>{backButton}<AdminButton type="submit" variant="primary" loading={busy}>Record refund</AdminButton></>
    : !open ? <AdminButton type="button" variant="primary" className="flex-1" onClick={onClose}>Done</AdminButton>
    : changingPrice ? <><AdminButton type="button" disabled={busy} onClick={() => { setChangingPrice(false); setError(""); }}>Cancel</AdminButton><AdminButton type="submit" variant="primary" loading={busy}>Save new price</AdminButton></>
    : <AdminButton type="submit" variant="primary" className="flex-1" loading={busy}>{total > 0 ? `Record ${short(total)} and finish` : "Finish"}</AdminButton>;

  const payment = checkout?.transactions.find(item => item.type === "PAYMENT");
  const menu = checkout && !loading && view === "CHECKOUT" && !changingPrice && <AdminMenu label="More options" disabled={busy}>
    {open && checkout.checkoutStatus === "OPEN" && <AdminMenuItem onClick={openPrice}>Change price</AdminMenuItem>}
    {open && <AdminMenuItem onClick={() => void completeOnly()}>Mark as completed only</AdminMenuItem>}
    <AdminMenuItem onClick={() => { setError(""); setView("POLICY"); }}>Policy they accepted</AdminMenuItem>
    {open && <AdminMenuItem onClick={onNoShow}>Record a no-show</AdminMenuItem>}
    {open && <AdminMenuItem danger onClick={onCancel}>Cancel appointment</AdminMenuItem>}
  </AdminMenu>;

  // Visits finished before these were asked for have neither.
  const notFilled = <span className="text-error">Not filled in</span>;
  const part = "min-w-0 space-y-4 rounded-lg border border-line p-4";
  return <AdminDialog size={open && view === "CHECKOUT" ? "lg" : "md"} busy={busy} onClose={onClose} actions={menu} footer={footer} bodyClassName="space-y-4"
    title={view === "REFUND" ? "Record refund" : view === "POLICY" ? "Policy they accepted" : checkout?.customerName ?? "Checkout"}
    description={checkout ? view === "CHECKOUT" ? `${checkout.serviceName || "Braiding service"} · ${formatSalonDateTime(checkout.appointmentDateTime)}` : checkout.customerName : undefined}
    onSubmit={submit && ((event: FormEvent) => { event.preventDefault(); submit(); })}>
    {loading ? <AdminLoading label="Loading checkout…" /> : !checkout ? <AdminLoadError onRetry={() => void load()}>{error || "The checkout could not be loaded."}</AdminLoadError> : <>
      {notice && <AdminAlert tone="success">{notice}</AdminAlert>}
      {error && <AdminAlert tone="error">{error}</AdminAlert>}

      {view === "CHECKOUT" && open && <>
        <div className="grid gap-4 sm:grid-cols-2">
          <section className={part} aria-label="Customer pays">
            <h3 className="font-semibold">Customer pays</h3>
            <div>
              <p className="text-3xl font-semibold tabular-nums tracking-tight" aria-live="polite">{short(total)}</p>
              <p className="mt-1 text-soft">{short(checkout.serviceTotalCents)}{checkout.depositCreditCents > 0 && ` minus ${short(checkout.depositCreditCents)} deposit`}{!changingPrice && checkout.checkoutStatus === "OPEN" && <> · <button type="button" onClick={openPrice} className="admin-text-action -my-2 text-sm">Change price</button></>}</p>
              {checkout.priceAdjustmentCents !== 0 && <p className="admin-meta mt-1 [overflow-wrap:anywhere]">Was {short(checkout.originalServiceTotalCents)}{checkout.priceAdjustmentReason && `. ${checkout.priceAdjustmentReason}`}{checkout.priceAdjustedBy ? ` (${checkout.priceAdjustedBy})` : ""}</p>}
            </div>
            <fieldset><legend className="admin-label">Paid with</legend><div className="grid grid-cols-2 gap-2">{METHODS.map(value => <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)} className="admin-choice justify-center">{methodName(value)}</button>)}</div></fieldset>
            <MoneyLine label="Tip" value={tip} placeholder="0" onChange={event => { setTip(digits(event.target.value)); setError(""); }} />
          </section>

          <section className={part} aria-label="Braider gets">
            <h3 className="font-semibold">Braider gets</h3>
            {choosing ? <AdminField label="Who braided the hair?" required error={braider.choice !== "other" && problems.who}>
              <select className="admin-input" aria-required aria-invalid={Boolean(problems.who) && braider.choice !== "other"} value={braider.choice} onChange={event => setBraider({ ...braider, choice: event.target.value })}>
                <option value="">Choose</option>
                {checkout.assignedStaffId && !braiders?.some(({ choice }) => choice === choiceOf(checkout)) && <option value={choiceOf(checkout)}>{doneBy({ assignedStaffName: checkout.braiderName ?? undefined })}</option>}
                {braiders?.map(({ choice, name }) => <option key={choice} value={choice}>{name}</option>)}
                <option value="other">Someone else</option>
              </select>
            </AdminField> : <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 [overflow-wrap:anywhere]"><span className="text-soft">Braided by</span> <span className="font-medium">{doneBy({ assignedStaffName: checkout.braiderName ?? undefined })}</span></p>
              <button type="button" onClick={() => setChoosing(true)} aria-label="Change who braided the hair" className="admin-text-action -my-2 text-sm">Change</button>
            </div>}
            {choosing && !braiders && <p className="admin-helper">Employees could not be loaded. Choose “Someone else” and type the name, or close and try again.</p>}
            {choosing && braider.choice === "other" && <AdminField label="Their name" required error={problems.who}><input className="admin-input" maxLength={100} aria-required aria-invalid={Boolean(problems.who)} value={braider.name} onChange={event => setBraider({ ...braider, name: event.target.value })} /></AdminField>}
            <MoneyLine label="Braider’s pay" aria-required value={braider.pay} error={problems.pay} onChange={event => setBraider({ ...braider, pay: digits(event.target.value) })} />
          </section>
        </div>

        {changingPrice ? <section className={cn(part, "bg-subtle")} aria-label="Change price">
          <h3 className="font-semibold">Change price</h3>
          <AdminSegmented className="flex" label="Price change" value={adjustmentDirection} onChange={setAdjustmentDirection} options={[{ value: "DECREASE", label: "Lower price" }, { value: "INCREASE", label: "Higher price" }]} />
          <AdminField label="Change by, in dollars" required hint={adjustmentCents ? `New price: ${short(Math.max(0, checkout.originalServiceTotalCents + (adjustmentDirection === "DECREASE" ? -adjustmentCents : adjustmentCents)))}` : `Original price: ${short(checkout.originalServiceTotalCents)}`}><input autoFocus required inputMode="decimal" value={adjustmentAmount} onChange={event => setAdjustmentAmount(digits(event.target.value))} className="admin-input" /></AdminField>
          <AdminField label="Reason" required><input required value={adjustmentReason} maxLength={500} placeholder="For example, extra length" onChange={event => setAdjustmentReason(event.target.value)} className="admin-input" /></AdminField>
        </section> : total > 0 && <fieldset className="flex flex-wrap items-center justify-between gap-x-6">
          <legend className="sr-only">Send a receipt</legend>
          <span aria-hidden="true" className="font-medium">Send a receipt</span>
          <div className="flex gap-x-6">
            <label className="flex min-h-10 cursor-pointer items-center gap-2"><input type="checkbox" checked={receiptEmail} onChange={event => setReceiptEmail(event.target.checked)} />Email</label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2"><input type="checkbox" checked={receiptSms} onChange={event => setReceiptSms(event.target.checked)} />Text</label>
          </div>
        </fieldset>}
      </>}

      {view === "CHECKOUT" && !open && <>
        <div className="text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--admin-action)] text-[var(--admin-on-action)]"><Check className="size-6" aria-hidden="true" /></span>
          <p className="mt-2 text-lg font-semibold">{payment ? `Paid ${short(checkout.amountPaidCents)}` : "Completed"}</p>
          <p className="text-soft">{payment ? `${methodName(payment.paymentMethod)} · Appointment completed` : "No payment details were saved."}</p>
        </div>
        <AdminSums rows={[
          checkout.priceAdjustmentCents !== 0 && ["Original price", short(checkout.originalServiceTotalCents)],
          checkout.priceAdjustmentCents !== 0 && ["Price change", `${checkout.priceAdjustmentCents > 0 ? "+" : "−"}${short(Math.abs(checkout.priceAdjustmentCents))}`],
          ["Service price", short(checkout.serviceTotalCents)],
          checkout.depositCreditCents > 0 && ["Deposit paid", `−${short(checkout.depositCreditCents)}`],
          checkout.tipCents > 0 && ["Tip", short(checkout.tipCents)],
        ]} total={payment && ["Paid at checkout", short(checkout.amountPaidCents)]} />
        <AdminSums className="border-t border-line pt-3" rows={[
          checkout.amountRefundedCents > 0 && ["Refunded", short(checkout.amountRefundedCents)],
          ["Braided by", doneBy({ assignedStaffName: checkout.braiderName ?? undefined }) || notFilled],
          ["Braider’s pay", checkout.braiderPayCents != null ? short(checkout.braiderPayCents) : notFilled],
        ]} />
        {payment && <div className="flex flex-wrap justify-center gap-2">
          <AdminButton type="button" disabled={busy} onClick={() => void sendReceipt()}>Send receipt</AdminButton>
          {refundable > 0 && <AdminButton type="button" disabled={busy} onClick={() => { setRefundAmount((refundable / 100).toFixed(2)); setRefundReason(""); setError(""); setNotice(""); setView("REFUND"); }}>Record refund</AdminButton>}
        </div>}
      </>}

      {view === "REFUND" && <>
        <AdminAlert tone="warning">Give the money back to the customer first, then record it here.</AdminAlert>
        <AdminField label="Amount in dollars" required hint={`Up to ${money(refundable)}`}><input required inputMode="decimal" value={refundAmount} onChange={event => setRefundAmount(digits(event.target.value))} className="admin-input" /></AdminField>
        <AdminField label="Reason" required><textarea required value={refundReason} maxLength={500} rows={3} onChange={event => setRefundReason(event.target.value)} className="admin-input" /></AdminField>
        <RequiredNote />
      </>}

      {view === "POLICY" && (checkout.depositPolicyAcceptedAt ? <div className="space-y-2 text-soft">
            <p>Accepted {formatServerTime(checkout.depositPolicyAcceptedAt)} · {checkout.depositPolicyVersion || "Booking policy"}</p>
            {checkout.bookingPolicySnapshot ? <div className="whitespace-pre-wrap rounded-md bg-subtle p-3">{checkout.bookingPolicySnapshot}</div> : <ul className="list-disc space-y-1 pl-5">
              <li>The approved deposit is non-refundable and is applied toward the service balance.</li>
              <li>Payments are final and non-refundable under the accepted booking policy.</li>
              {checkout.offSessionConsentAt && <li>A missed appointment may result in a fee equal to 60% of the scheduled service price, with the deposit credited toward that fee.</li>}
              {checkout.offSessionConsentAt && <li>The customer authorized the salon to save the deposit card and charge an eligible remaining no-show balance.</li>}
            </ul>}
            {checkout.offSessionConsentAt && <p>No-show charge accepted {formatServerTime(checkout.offSessionConsentAt)} · {checkout.offSessionConsentPolicyVersion || "Recorded policy"}</p>}
          </div> : <p className="text-soft">No acceptance was recorded{checkout.bookingSource === "OWNER" ? " because the salon created this appointment" : ""}.</p>)}
    </>}
  </AdminDialog>;
}

/** A dollar amount on one line, with its label on the left. */
function MoneyLine({ label, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return <div>
    <label className="flex items-center justify-between gap-3"><span className="font-medium">{label}{props["aria-required"] && <RequiredMark />}</span>
      <span className="relative w-28 shrink-0"><span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-soft">$</span><input inputMode="decimal" aria-invalid={Boolean(error)} className="admin-input pl-6 tabular-nums" {...props} /></span>
    </label>
    {error && <p role="alert" className="admin-field-error">{error}</p>}
  </div>;
}
