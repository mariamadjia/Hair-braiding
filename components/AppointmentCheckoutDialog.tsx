"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AdminAlert, AdminButton, AdminDialog, AdminField, AdminLoadError, AdminLoading, AdminSegmented, AdminSums, RequiredNote } from "@/components/admin/AdminUI";
import { formatCents as money, formatSalonDateTime, statusLabel } from "@/lib/admin-format";
import { formatServerTime } from "@/lib/server-time";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";

type Transaction = { id: number; type: "PAYMENT" | "REFUND"; paymentMethod: string; amountCents: number };
type Checkout = {
  appointmentId: number; customerName: string; customerEmail?: string; customerPhone: string; serviceName?: string;
  appointmentDateTime: string; appointmentStatus: string; serviceTotalCents: number; depositCreditCents: number;
  originalServiceTotalCents: number; priceAdjustmentCents: number; priceAdjustmentReason?: string; priceAdjustedAt?: string; priceAdjustedBy?: string;
  tipCents: number; amountPaidCents: number; amountRefundedCents: number; balanceDueCents: number;
  checkoutStatus: string; bookingSource?: "CUSTOMER" | "OWNER"; depositPolicyVersion?: string;
  depositPolicyAcceptedAt?: string; bookingPolicySnapshot?: string; offSessionConsentPolicyVersion?: string; offSessionConsentAt?: string;
  transactions: Transaction[];
};
type PaymentMethod = "CASH" | "ZELLE" | "CASH_APP" | "OTHER";
type View = "ACTIONS" | "PAYMENT" | "REFUND" | "ADJUSTMENT";

const read = async <T,>(response: Response): Promise<T> => { const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || body.message || "That did not work. Try again."); return body as T; };

export default function AppointmentCheckoutDialog({ appointmentId, onClose, onChanged, onComplete, onNoShow, onCancel }: {
  appointmentId: number; onClose: () => void; onChanged: () => Promise<void> | void;
  onComplete: () => void; onNoShow: () => void; onCancel: () => void;
}) {
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [view, setView] = useState<View>("ACTIONS");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [tip, setTip] = useState("0");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptEmail, setReceiptEmail] = useState(false);
  const [receiptSms, setReceiptSms] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [adjustmentDirection, setAdjustmentDirection] = useState<"INCREASE" | "DECREASE">("INCREASE");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const headers = () => { const token = getAuthToken(); return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }; };

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setCheckout(await read<Checkout>(await fetch(`${API_BASE_URL}/api/checkouts/${appointmentId}`, { headers: headers(), cache: "no-store" }))); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The checkout could not be loaded. Try again."); }
    finally { setLoading(false); }
  }, [appointmentId]);
  useEffect(() => { void load(); }, [load]);

  const submitPayment = async () => {
    if (!checkout) return;
    const tipCents = Math.round(Number(tip || 0) * 100);
    if (!Number.isFinite(tipCents) || tipCents < 0) { setError("Enter a valid tip amount."); return; }
    setBusy(true); setError("");
    try {
      const updated = await read<Checkout>(await fetch(`${API_BASE_URL}/api/checkouts/${appointmentId}/external-payment`, { method: "POST", headers: headers(), body: JSON.stringify({ paymentMethod: method, tipCents, externalReference: reference || null, adminNotes: notes || null, receiptEmail, receiptSms }) }));
      setCheckout(updated); setView("ACTIONS"); setNotice(receiptEmail || receiptSms ? "Payment recorded and appointment completed. The receipt is on its way." : "Payment recorded and appointment completed. No receipt was sent."); await onChanged();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The payment could not be recorded. Try again."); }
    finally { setBusy(false); }
  };
  const sendReceipt = async () => {
    if (!checkout) return; setBusy(true); setError("");
    try { setCheckout(await read<Checkout>(await fetch(`${API_BASE_URL}/api/checkouts/${appointmentId}/receipt`, { method: "POST", headers: headers(), body: JSON.stringify({ email: true, sms: true }) }))); setNotice("The receipt is being sent by email and text."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The receipt could not be sent. Try again."); }
    finally { setBusy(false); }
  };
  const submitRefund = async () => {
    if (!checkout) return; const amountCents = Math.round(Number(refundAmount) * 100);
    if (!Number.isFinite(amountCents) || amountCents < 1 || !refundReason.trim()) { setError("Enter the refund amount and a reason."); return; }
    setBusy(true); setError("");
    try { const updated = await read<Checkout>(await fetch(`${API_BASE_URL}/api/checkouts/${appointmentId}/refunds`, { method: "POST", headers: headers(), body: JSON.stringify({ amountCents, reason: refundReason.trim(), externalReference: null }) })); setCheckout(updated); setView("ACTIONS"); setNotice("Refund recorded. The receipt is on its way."); await onChanged(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The refund could not be recorded. Try again."); }
    finally { setBusy(false); }
  };
  const submitAdjustment = async () => {
    if (!checkout) return;
    const cents = Math.round(Number(adjustmentAmount) * 100);
    if (!Number.isFinite(cents) || cents < 1 || !adjustmentReason.trim()) { setError("Enter the amount and a reason."); return; }
    const adjustmentCents = adjustmentDirection === "DECREASE" ? -cents : cents;
    setBusy(true); setError("");
    try {
      const updated = await read<Checkout>(await fetch(`${API_BASE_URL}/api/checkouts/${appointmentId}/price-adjustment`, { method: "PATCH", headers: headers(), body: JSON.stringify({ adjustmentCents, reason: adjustmentReason.trim() }) }));
      setCheckout(updated); setView("ACTIONS"); setNotice("Price changed and saved in the history."); await onChanged();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The price could not be changed. Try again."); }
    finally { setBusy(false); }
  };

  const refundable = checkout ? checkout.amountPaidCents - checkout.amountRefundedCents : 0;
  const back = () => { setView("ACTIONS"); setError(""); };
  const digits = (value: string) => value.replace(/[^0-9.]/g, "");
  const adjustedTotal = checkout ? Math.max(0, checkout.originalServiceTotalCents + (adjustmentDirection === "DECREASE" ? -1 : 1) * Math.round(Number(adjustmentAmount) * 100)) : 0;
  const forms = {
    PAYMENT: { title: "Record payment", submit: submitPayment, label: "Record payment and complete" },
    REFUND: { title: "Record refund", submit: submitRefund, label: "Record refund" },
    ADJUSTMENT: { title: "Change price", submit: submitAdjustment, label: "Save new price" },
  };
  const form = view === "ACTIONS" ? null : forms[view];
  const approved = checkout?.appointmentStatus === "APPROVED";

  return <AdminDialog title={form?.title ?? "Checkout"} description={checkout ? `${checkout.customerName} · ${checkout.serviceName || "Braiding service"}` : undefined} busy={busy} onClose={onClose} onSubmit={form ? event => { event.preventDefault(); void form.submit(); } : undefined} bodyClassName="space-y-4" footer={form && <>
    <AdminButton type="button" disabled={busy} onClick={back}><ChevronLeft/>Back</AdminButton>
    <AdminButton type="submit" variant="primary" loading={busy}>{form.label}</AdminButton>
  </>}>
    {loading ? <AdminLoading label="Loading checkout…"/> : !checkout ? <AdminLoadError onRetry={() => void load()}>{error || "The checkout could not be loaded."}</AdminLoadError> : <>
      {notice && <AdminAlert tone="success">{notice}</AdminAlert>}
      {error && <AdminAlert tone="error">{error}</AdminAlert>}

      <div className="rounded-md bg-subtle p-4">
        <p className="mb-3 text-soft">{formatSalonDateTime(checkout.appointmentDateTime)}</p>
        <AdminSums rows={[
          checkout.priceAdjustmentCents !== 0 && ["Original price", money(checkout.originalServiceTotalCents)],
          checkout.priceAdjustmentCents !== 0 && ["Price change", `${checkout.priceAdjustmentCents > 0 ? "+" : "−"}${money(Math.abs(checkout.priceAdjustmentCents))}`],
          ["Service price", money(checkout.serviceTotalCents)],
          ["Deposit paid", `−${money(checkout.depositCreditCents)}`],
          checkout.tipCents > 0 && ["Tip", money(checkout.tipCents)],
          checkout.amountRefundedCents > 0 && ["Refunded", money(checkout.amountRefundedCents)],
        ]} total={["Balance due", money(checkout.balanceDueCents)]}/>
        {checkout.priceAdjustmentReason && <p className="admin-meta mt-3">Price changed: {checkout.priceAdjustmentReason}{checkout.priceAdjustedBy ? ` (${checkout.priceAdjustedBy})` : ""}</p>}
      </div>

      {view === "ACTIONS" && <>
        <ul className="divide-y divide-line rounded-md border border-line">
          {approved && checkout.balanceDueCents > 0 && <Action title="Record payment" detail={`${money(checkout.balanceDueCents)} due. Cash, Zelle, Cash App or other.`} onClick={() => setView("PAYMENT")}/>}
          {approved && checkout.balanceDueCents <= 0 && <Action title="Record payment" detail="Cash, Zelle, Cash App or other" onClick={() => setView("PAYMENT")}/>}
          {approved && checkout.checkoutStatus === "OPEN" && <Action title="Change price" detail="Make the price higher or lower, with a reason" onClick={() => {
            setAdjustmentDirection(checkout.priceAdjustmentCents < 0 ? "DECREASE" : "INCREASE");
            setAdjustmentAmount(checkout.priceAdjustmentCents ? (Math.abs(checkout.priceAdjustmentCents) / 100).toFixed(2) : "");
            setAdjustmentReason(checkout.priceAdjustmentReason || "");
            setView("ADJUSTMENT");
          }}/>}
          {approved && <Action title="Mark as completed" detail="Counts the balance as paid" onClick={() => { onClose(); onComplete(); }}/>}
          {checkout.transactions.some(item => item.type === "PAYMENT") && <Action disabled={busy} title="Send receipt" detail="By email and text" onClick={() => void sendReceipt()}/>}
          {refundable > 0 && <Action title="Record refund" detail={`Up to ${money(refundable)}`} onClick={() => { setRefundAmount((refundable / 100).toFixed(2)); setRefundReason(""); setView("REFUND"); }}/>}
          {approved && <Action title="Record a no-show" detail="Choose the fee on the next step" onClick={() => { onClose(); onNoShow(); }}/>}
          {approved && <Action danger title="Cancel appointment" detail="You will be asked for a reason" onClick={() => { onClose(); onCancel(); }}/>}
        </ul>
        <details className="rounded-md border border-line px-4 py-3">
          <summary className="font-medium">Policy the customer accepted</summary>
          {checkout.depositPolicyAcceptedAt ? <div className="mt-3 space-y-2 text-soft">
            <p>Accepted {formatServerTime(checkout.depositPolicyAcceptedAt)} · {checkout.depositPolicyVersion || "Booking policy"}</p>
            {checkout.bookingPolicySnapshot ? <div className="whitespace-pre-wrap rounded-md bg-subtle p-3">{checkout.bookingPolicySnapshot}</div> : <ul className="list-disc space-y-1 pl-5">
              <li>The approved deposit is non-refundable and is applied toward the service balance.</li>
              <li>Payments are final and non-refundable under the accepted booking policy.</li>
              {checkout.offSessionConsentAt && <li>A missed appointment may result in a fee equal to 60% of the scheduled service price, with the deposit credited toward that fee.</li>}
              {checkout.offSessionConsentAt && <li>The customer authorized the salon to save the deposit card and charge an eligible remaining no-show balance.</li>}
            </ul>}
            {checkout.offSessionConsentAt && <p>No-show charge accepted {formatServerTime(checkout.offSessionConsentAt)} · {checkout.offSessionConsentPolicyVersion || "Recorded policy"}</p>}
          </div> : <p className="mt-2 text-soft">No acceptance was recorded{checkout.bookingSource === "OWNER" ? " because the salon created this appointment" : ""}.</p>}
        </details>
      </>}

      {view === "PAYMENT" && <>
        <AdminAlert tone="warning">Only record money you have already received. No card is charged here.</AdminAlert>
        <fieldset><legend className="admin-label">How did they pay?</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(["CASH", "ZELLE", "CASH_APP", "OTHER"] as PaymentMethod[]).map(value => <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)} className="admin-choice justify-center">{value === "CASH_APP" ? "Cash App" : statusLabel(value)}</button>)}</div></fieldset>
        <AdminField label="Tip in dollars" optional><input inputMode="decimal" value={tip} onChange={event => setTip(digits(event.target.value))} className="admin-input"/></AdminField>
        <AdminField label="Payment reference" optional hint="For example, the Zelle confirmation number."><input value={reference} maxLength={255} onChange={event => setReference(event.target.value)} className="admin-input"/></AdminField>
        <AdminField label="Note" optional><textarea value={notes} maxLength={500} rows={2} onChange={event => setNotes(event.target.value)} className="admin-input"/></AdminField>
        <fieldset><legend className="admin-label">Send a receipt <span className="admin-optional">(optional)</span></legend><div className="flex flex-wrap gap-x-6">
          <label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={receiptEmail} onChange={event => setReceiptEmail(event.target.checked)}/>By email</label>
          <label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={receiptSms} onChange={event => setReceiptSms(event.target.checked)}/>By text</label>
        </div></fieldset>
      </>}
      {view === "REFUND" && <>
        <AdminAlert tone="warning">Give the money back to the customer first, then record it here.</AdminAlert>
        <AdminField label="Amount in dollars" required><input required inputMode="decimal" value={refundAmount} onChange={event => setRefundAmount(digits(event.target.value))} className="admin-input"/></AdminField>
        <AdminField label="Reason" required><textarea required value={refundReason} maxLength={500} rows={3} onChange={event => setRefundReason(event.target.value)} className="admin-input"/></AdminField>
        <RequiredNote/>
      </>}
      {view === "ADJUSTMENT" && <>
        <AdminSegmented className="flex" label="Price change" value={adjustmentDirection} onChange={setAdjustmentDirection} options={[{ value: "INCREASE", label: "Higher price" }, { value: "DECREASE", label: "Lower price" }]}/>
        <AdminField label="Change by, in dollars" required hint={adjustmentAmount && Number.isFinite(Number(adjustmentAmount)) ? `New service price: ${money(adjustedTotal)}` : `Original price: ${money(checkout.originalServiceTotalCents)}`}><input required inputMode="decimal" value={adjustmentAmount} onChange={event => setAdjustmentAmount(digits(event.target.value))} className="admin-input"/></AdminField>
        <AdminField label="Reason" required hint="For example, extra length or a courtesy discount."><textarea required value={adjustmentReason} maxLength={500} rows={3} onChange={event => setAdjustmentReason(event.target.value)} className="admin-input"/></AdminField>
        <p className="text-soft">This does not charge the customer’s card. The original price stays in the history.</p>
      </>}
    </>}
  </AdminDialog>;
}

function Action({ title, detail, onClick, danger = false, disabled = false }: { title: string; detail: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return <li><button type="button" disabled={disabled} onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle disabled:opacity-50"><span className="min-w-0 flex-1"><span className={`block font-medium ${danger ? "text-error" : ""}`}>{title}</span><span className="block text-soft">{detail}</span></span><ChevronRight className="size-4 text-faint"/></button></li>;
}
