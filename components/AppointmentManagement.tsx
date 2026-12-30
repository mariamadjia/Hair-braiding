"use client";

import { memo, useCallback, useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import { Calendar, CalendarDays, ChevronDown, DollarSign, Ellipsis, FileText, List, ListFilter, Mail, MessageSquare, Phone, Plus, Scissors, Search } from "lucide-react";
import {
    AdminAlert, AdminBadge, AdminButton, AdminCard, AdminDetails, AdminDialog, AdminEmptyState, AdminField, AdminIconButton, AdminLoading, AdminMenu, AdminMenuItem, AdminPage, AdminPageHeader,
    AdminPagination, AdminRefresh, AdminSearch, AdminSegmented, AdminSums, AdminTabs, adminUi
} from "@/components/admin/AdminUI";
import { formatCents, formatMoney, formatSalonDateTime, formatSalonTime, humanize, paymentStatus, plural, statusLabel, updatedAt, type Tone } from "@/lib/admin-format";
import { cardStatuses, hasNotificationIssue, hasPaymentIssue, rowStatuses } from "@/lib/appointment-status";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { getAuthToken, removeAuthToken } from "@/lib/utils/auth";
import { API_BASE_URL } from "@/lib/config/api";
import { formatServerTime, parseServerTime } from "@/lib/server-time";
import CalendarView, { CalendarRange } from "./CalendarView";
import OwnerAppointmentModal from "./OwnerAppointmentModal";
import ManageAvailabilityPicker, { ManageSlot } from "./ManageAvailabilityPicker";
import { PhoneAppointmentCard, PhoneCalendar, PhoneDayGroups, StatusLines, dayLabel, dayOf, groupByDay } from "./AppointmentPhone";
import AppointmentCheckoutDialog from "./AppointmentCheckoutDialog";

type NoShowFee = {
    appointmentId: number; scheduledServicePriceCents: number; feeRatePercent: number;
    totalFeeCents: number; depositCreditCents: number; amountToChargeCents: number;
    feeDecision: string; paymentStatus: string; paymentMethodBrand?: string;
    paymentMethodLast4?: string; failureMessage?: string; eligibleAt: string;
    normalDeadlineAt: string; automaticChargeDeadlineAt: string;
    overdueConfirmationRequired: boolean; automaticChargeAllowed: boolean;
    bookingRestricted?: boolean; consentRecordedAt?: string; chargeAttemptCount?: number;
    chargeAttemptedAt?: string; paidAt?: string; adminNote?: string;
};

export type Appointment = {
    id: number;
    customer: { id: number; firstName: string; lastName: string; email: string; phoneNumber: string };
    service?: { id: number; name: string; description: string };
    selectedService?: string;
    selectedSize?: string;
    selectedLength?: string;
    selectedFoundation?: string;
    selectedTexture?: string;
    price?: string;
    appointmentDateTime: string;
    appointmentEndDateTime?: string;
    status: string;
    notes?: string;
    adminNotes?: string;
    approvedByName?: string;
    approvedAt?: string;
    createdAt: string;
    updatedAt: string;
    paymentStatus?: string;
    paymentIntentId?: string;
    depositAmount?: number;
    durationMinutes?: number;
    paymentMethodBrand?: string;
    paymentMethodLast4?: string;
    paymentAuthorizationExpiresAt?: string;
    notificationStatus?: string;
    notificationLastAttemptAt?: string;
    cancelledByCustomer?: boolean;
    customerCancellationReason?: string;
    selfServiceChangeCount?: number;
    lastSelfServiceChangeAt?: string;
    rescheduledFromDateTime?: string;
    noShowFee?: NoShowFee;
    bookingSource?: "CUSTOMER" | "OWNER";
    depositRequired?: boolean;
    depositLinkExpiresAt?: string;
    depositWaivedAt?: string;
    assignedStaffId?: number;
    assignedStaffName?: string;
};

type WorkflowView = "NEEDS_ACTION" | "UPCOMING" | "CHECKOUT" | "HISTORY";
type DetailFilter = "ALL" | "READY_FOR_APPROVAL" | "AWAITING_PAYMENT" | "CAPTURE_PROCESSING" | "PAYMENT_ISSUE" | "APPROVED" | "PAST" | "COMPLETED" | "DENIED" | "CANCELLED" | "NO_SHOW";
type SortChoice = "appointment-asc" | "appointment-desc" | "requested-desc" | "payment";
type ActionKind = "approve" | "deny" | "complete" | "cancel" | "no-show";

const WORKFLOW_VIEWS: { value: WorkflowView; label: string }[] = [
    { value: "NEEDS_ACTION", label: "Needs action" },
    { value: "UPCOMING", label: "Upcoming" },
    { value: "CHECKOUT", label: "Checkout" },
    { value: "HISTORY", label: "History" }
];
const DETAIL_OPTIONS: Record<WorkflowView, { value: DetailFilter; label: string }[]> = {
    NEEDS_ACTION: [
        { value: "ALL", label: "Everything that needs action" },
        { value: "AWAITING_PAYMENT", label: "Waiting for deposit" },
        { value: "READY_FOR_APPROVAL", label: "Ready for approval" },
        { value: "CAPTURE_PROCESSING", label: "Taking deposit" },
        { value: "PAYMENT_ISSUE", label: "Payment or message problem" }
    ],
    UPCOMING: [
        { value: "ALL", label: "All upcoming" },
        { value: "APPROVED", label: "Approved" },
        { value: "CAPTURE_PROCESSING", label: "Taking deposit" }
    ],
    CHECKOUT: [
        { value: "ALL", label: "Ready for checkout" }
    ],
    HISTORY: [
        { value: "ALL", label: "All history" },
        { value: "PAST", label: "Past" },
        { value: "COMPLETED", label: "Completed" },
        { value: "DENIED", label: "Denied" },
        { value: "CANCELLED", label: "Cancelled" },
        { value: "NO_SHOW", label: "No-show" }
    ]
};

const localDateTime = (date: Date) => {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const salonDate = (value?: string) => {
    if (!value) return null;
    const parsed = new Date(`${value.replace(/Z$/, "")}Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const salonNow = () => {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(item => item.type === type)?.value || 0);
    return new Date(Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second")));
};

const servicePrice = (value?: string) => {
    if (!value) return null;
    const amount = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(amount) ? formatMoney(amount) : value;
};
const serviceOf = (appointment: Appointment) => appointment.selectedService || appointment.service?.name || "Service not specified";
const foundationOf = (appointment: Appointment) => appointment.selectedFoundation && (appointment.selectedFoundation === "KNOTLESS" ? "Knotless" : "Regular");

const textLink = (appointment: Appointment) => `sms:${appointment.customer.phoneNumber.replace(/[^+\d]/g, "")}`;

/** Opens a text to the customer. A note on an appointment the salon created was typed by the salon, so there is no one to reply to. */
const ReplyLink = ({ appointment, className }: { appointment: Appointment; className?: string }) => appointment.bookingSource !== "OWNER" && appointment.customer.phoneNumber
    ? <a href={textLink(appointment)} aria-label={`Reply to ${appointment.customer.firstName} ${appointment.customer.lastName} by text`} className={cn("admin-text-action shrink-0", className)}>Reply</a> : null;

/** The note in the list: two lines, with "Read more" only when there is more to read. */
function RowNote({ appointment, note }: { appointment: Appointment; note: string }) {
    const text = useRef<HTMLParagraphElement>(null);
    const [long, setLong] = useState(false);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const element = text.current;
        if (!element || open) return;
        const observer = new ResizeObserver(() => setLong(element.scrollHeight > element.clientHeight + 1));
        observer.observe(element);
        return () => observer.disconnect();
    }, [note, open]);
    const wide = long || open;
    // The long form keeps the space Reply took beside the text, so the text never re-wraps between the two forms.
    return <div className={cn("admin-note mt-[0.4375rem]", wide && "flex-wrap")}>
        <MessageSquare aria-hidden="true" />
        <p ref={text} className={cn("min-w-0 [overflow-wrap:anywhere]", wide && "flex-1 pr-[3.25rem]", open ? "whitespace-pre-wrap" : "line-clamp-2")}><span className="sr-only">Note: </span>{note}</p>
        {wide ? <div className="-my-1.5 flex basis-full gap-4 pl-[1.375rem]">
            <button type="button" aria-expanded={open} aria-label={`${open ? "Show less" : "Read more"} of the note from ${appointment.customer.firstName} ${appointment.customer.lastName}`} onClick={() => setOpen(!open)} className="admin-text-action text-sm font-normal">{open ? "Show less" : "Read more"}</button>
            <ReplyLink appointment={appointment} className="text-sm font-normal" />
        </div> : <ReplyLink appointment={appointment} className="-my-1.5 ml-1.5 text-sm font-normal" />}
    </div>;
}

const ACTION_TEXT: Record<ActionKind, { title: string; confirm: string; note: string }> = {
    approve: { title: "Approve appointment", confirm: "Approve", note: "Note" },
    deny: { title: "Deny appointment", confirm: "Deny appointment", note: "Reason" },
    complete: { title: "Mark as completed", confirm: "Mark as completed", note: "Note" },
    cancel: { title: "Cancel appointment", confirm: "Cancel appointment", note: "Reason" },
    "no-show": { title: "Record a no-show", confirm: "Record no-show", note: "Private note" }
};

const matchesWorkflow = (appointment: Appointment, workflow: WorkflowView, detail: DetailFilter) => {
    const now = salonNow();
    const appointmentTime = salonDate(appointment.appointmentDateTime) || new Date(0);
    const captureProcessing = appointment.status === "PENDING" && Boolean(appointment.approvedAt);
    const paymentIssue = ["CAPTURE_FAILED", "CANCELLATION_FAILED", "FAILED"].includes(appointment.paymentStatus || "")
        || ["UNPAID", "PROCESSING", "FAILED"].includes(appointment.noShowFee?.paymentStatus || "");
    const notificationIssue = appointment.notificationStatus?.includes("FAILED");
    const actionablePending = appointment.status === "PENDING"
        && (["AUTHORIZED", "CAPTURED", "NOT_REQUIRED"].includes(appointment.paymentStatus || "") || Boolean(appointment.approvedAt));
    const ownerAwaitingPayment = appointment.bookingSource === "OWNER"
        && appointment.status === "PENDING" && appointment.depositRequired && appointment.paymentStatus === "PENDING";
    const viewMatch = workflow === "NEEDS_ACTION"
        ? actionablePending || ownerAwaitingPayment || paymentIssue || notificationIssue
        : workflow === "UPCOMING"
            ? captureProcessing || (appointment.status === "APPROVED" && appointmentTime >= now)
            : workflow === "CHECKOUT"
                ? appointment.status === "APPROVED" && appointmentTime <= now
                : ["DENIED", "CANCELLED", "COMPLETED", "NO_SHOW"].includes(appointment.status)
                    || (appointment.status === "APPROVED" && appointmentTime <= now);
    if (!viewMatch || detail === "ALL") return viewMatch;
    return {
        READY_FOR_APPROVAL: appointment.status === "PENDING" && !appointment.approvedAt && ["AUTHORIZED", "CAPTURED", "NOT_REQUIRED"].includes(appointment.paymentStatus || "") && appointmentTime > now,
        AWAITING_PAYMENT: appointment.status === "PENDING" && !appointment.approvedAt && ["PENDING", "CANCELLED"].includes(appointment.paymentStatus || ""),
        CAPTURE_PROCESSING: captureProcessing,
        PAYMENT_ISSUE: paymentIssue,
        APPROVED: appointment.status === "APPROVED",
        PAST: appointmentTime < now,
        COMPLETED: appointment.status === "COMPLETED",
        DENIED: appointment.status === "DENIED",
        CANCELLED: appointment.status === "CANCELLED",
        NO_SHOW: appointment.status === "NO_SHOW"
    }[detail];
};

function AppointmentManagement() {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [calendarAppointments, setCalendarAppointments] = useState<Appointment[]>([]);
    const [loading, setLoading] = useState(true);
    const [calendarLoading, setCalendarLoading] = useState(false);
    const [workflow, setWorkflow] = useState<WorkflowView>("NEEDS_ACTION");
    const [detail, setDetail] = useState<DetailFilter>("ALL");
    const [workflowCounts, setWorkflowCounts] = useState<Record<WorkflowView, number>>({ NEEDS_ACTION: 0, UPCOMING: 0, CHECKOUT: 0, HISTORY: 0 });
    const [sort, setSort] = useState<SortChoice>("appointment-asc");
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [actionLoading, setActionLoading] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
    const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
    const [checkoutAppointment, setCheckoutAppointment] = useState<Appointment | null>(null);
    const [action, setAction] = useState<{ kind: ActionKind; appointment: Appointment } | null>(null);
    const [actionNotes, setActionNotes] = useState("");
    const [confirmOverdue, setConfirmOverdue] = useState(false);
    const [noShowDecision, setNoShowDecision] = useState<"ACTIVE" | "ADJUSTED" | "WAIVED">("ACTIVE");
    const [adjustedFee, setAdjustedFee] = useState("");
    const [noShowResult, setNoShowResult] = useState<NoShowFee | null>(null);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [activeCalendarRange, setActiveCalendarRange] = useState<CalendarRange | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [rescheduleAppointment, setRescheduleAppointment] = useState<Appointment | null>(null);
    const [rescheduleReason, setRescheduleReason] = useState("");
    const phone = usePhone();
    const [searchOpen, setSearchOpen] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [actionsOpen, setActionsOpen] = useState(false);
    const listRequestRef = useRef<AbortController | null>(null);
    const calendarRequestRef = useRef<AbortController | null>(null);

    const authHeaders = useCallback((): HeadersInit => {
        const token = getAuthToken();
        return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    }, []);

    const readResponse = useCallback(async (response: Response) => {
        if (response.ok) return response.json();
        const body = await response.json().catch(() => ({}));
        if (response.status === 401 || response.status === 403) {
            removeAuthToken();
            throw new Error("Your session has expired. Sign in again.");
        }
        throw new Error(body.error || body.message || "That did not work. Try again.");
    }, []);

    const fetchAppointments = useCallback(async (quiet = false) => {
        listRequestRef.current?.abort();
        const controller = new AbortController();
        listRequestRef.current = controller;
        if (!quiet) setLoading(true);
        if (!quiet) setError(null);
        try {
            const sortBy = sort === "requested-desc" ? "createdAt" : sort === "payment" ? "paymentStatus" : "appointmentDateTime";
            const sortDir = sort === "appointment-asc" ? "asc" : "desc";
            const params = new URLSearchParams({
                view: workflow, detail, q: deferredQuery.trim(), page: String(page), size: "20", sortBy, sortDir
            });
            const url = `${API_BASE_URL}/api/appointments/workflow?${params}`;
            const [data, counts] = await Promise.all([
                fetch(url, { headers: authHeaders(), cache: "no-store", signal: controller.signal }).then(readResponse),
                fetch(`${API_BASE_URL}/api/appointments/workflow-counts`, {
                    headers: authHeaders(), cache: "no-store", signal: controller.signal
                }).then(readResponse)
            ]);
            if (Array.isArray(data)) {
                setAppointments(data);
                setTotalPages(1);
                setTotalElements(data.length);
            } else {
                setAppointments(data.content ?? []);
                setTotalPages(data.totalPages ?? 0);
                setTotalElements(data.totalElements ?? 0);
            }
            setWorkflowCounts(counts);
            setLastUpdated(new Date());
        } catch (err) {
            if (controller.signal.aborted) return;
            const message = err instanceof Error ? err.message : "Appointments could not be loaded. Try again.";
            if (!quiet || message.includes("session has expired")) setError(message);
        } finally {
            if (listRequestRef.current === controller) {
                listRequestRef.current = null;
                setLoading(false);
            }
        }
    }, [authHeaders, deferredQuery, detail, page, readResponse, sort, workflow]);

    useEffect(() => { void fetchAppointments(); }, [fetchAppointments]);

    const fetchCalendarRange = useCallback(async ({ start, end }: CalendarRange, quiet = false) => {
        calendarRequestRef.current?.abort();
        const controller = new AbortController();
        calendarRequestRef.current = controller;
        if (!quiet) setCalendarLoading(true);
        if (!quiet) setError(null);
        try {
            const params = new URLSearchParams({ startDate: localDateTime(start), endDate: localDateTime(end), size: "200" });
            const data = await readResponse(await fetch(
                `${API_BASE_URL}/api/appointments/date-range?${params}`,
                { headers: authHeaders(), cache: "no-store", signal: controller.signal }
            ));
            const items: Appointment[] = Array.isArray(data) ? data : (data.content ?? []);
            setCalendarAppointments(items.filter(item => matchesWorkflow(item, workflow, detail)));
            setLastUpdated(new Date());
        } catch (err) {
            if (controller.signal.aborted) return;
            const message = err instanceof Error ? err.message : "The calendar could not be loaded. Try again.";
            if (!quiet || message.includes("session has expired")) setError(message);
        } finally {
            if (calendarRequestRef.current === controller) {
                calendarRequestRef.current = null;
                setCalendarLoading(false);
            }
        }
    }, [authHeaders, detail, readResponse, workflow]);

    const handleCalendarRange = useCallback(async (range: CalendarRange) => {
        setActiveCalendarRange(range);
        await fetchCalendarRange(range);
    }, [fetchCalendarRange]);

    const refreshCurrentView = useCallback(async () => {
        if (viewMode === "calendar" && activeCalendarRange) await fetchCalendarRange(activeCalendarRange);
        else await fetchAppointments();
    }, [activeCalendarRange, fetchAppointments, fetchCalendarRange, viewMode]);

    useEffect(() => {
        const refreshQuietly = () => {
            if (document.visibilityState !== "visible") return;
            if (viewMode === "calendar" && activeCalendarRange) void fetchCalendarRange(activeCalendarRange, true);
            else void fetchAppointments(true);
        };
        const timer = window.setInterval(refreshQuietly, 15_000);
        window.addEventListener("focus", refreshQuietly);
        document.addEventListener("visibilitychange", refreshQuietly);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", refreshQuietly);
            document.removeEventListener("visibilitychange", refreshQuietly);
        };
    }, [activeCalendarRange, fetchAppointments, fetchCalendarRange, viewMode]);

    const changeWorkflow = (next: WorkflowView) => {
        setWorkflow(next);
        setDetail("ALL");
        // Phones hide the sort choice, so History starts with the latest visit there.
        if (phone && sort === usualSort(workflow)) setSort(usualSort(next));
        setPage(0);
        setSelectedAppointment(null);
    };

    const usualSort = (view: WorkflowView): SortChoice => phone && view === "HISTORY" ? "appointment-desc" : "appointment-asc";
    const centralNow = salonNow;
    const today = salonNow().toISOString().slice(0, 10);
    const isPast = (appointment: Appointment) => (salonDate(appointment.appointmentDateTime)?.getTime() ?? 0) <= centralNow().getTime();
    const isToday = (appointment: Appointment) => {
        const date = salonDate(appointment.appointmentDateTime);
        const now = centralNow();
        return Boolean(date) && date!.getUTCFullYear() === now.getUTCFullYear()
            && date!.getUTCMonth() === now.getUTCMonth() && date!.getUTCDate() === now.getUTCDate();
    };
    const canApprove = (appointment: Appointment) => appointment.status === "PENDING"
        && !appointment.approvedAt
        && ["AUTHORIZED", "CAPTURED", "NOT_REQUIRED"].includes(appointment.paymentStatus || "")
        && !isPast(appointment);
    const awaitingOwnerDeposit = (appointment: Appointment) => appointment.bookingSource === "OWNER"
        && appointment.status === "PENDING" && appointment.depositRequired && appointment.paymentStatus === "PENDING";
    const canReschedule = (appointment: Appointment) => ["PENDING", "APPROVED"].includes(appointment.status)
        && (!isPast(appointment) || isToday(appointment)) && Boolean(appointment.service?.id);

    const submitReschedule = async (slot: ManageSlot) => {
        if (!rescheduleAppointment) return;
        setActionLoading(rescheduleAppointment.id); setError(null); setNotice(null);
        try {
            await readResponse(await fetch(`${API_BASE_URL}/api/appointments/${rescheduleAppointment.id}/reschedule`, {
                method: "PUT", headers: authHeaders(),
                body: JSON.stringify({ appointmentDateTime: slot.startTime, reason: rescheduleReason.trim() || null })
            }));
            setNotice("Appointment rescheduled. The customer is being notified.");
            setRescheduleAppointment(null); setRescheduleReason(""); setSelectedAppointment(null);
            await refreshCurrentView();
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "The appointment could not be rescheduled. Try again.");
        } finally { setActionLoading(null); }
    };

    const resendOwnerDepositLink = async (appointment: Appointment) => {
        setActionLoading(appointment.id); setError(null); setNotice(null);
        try {
            await readResponse(await fetch(`${API_BASE_URL}/api/admin/appointments/${appointment.id}/deposit-link/resend`, {
                method: "POST", headers: authHeaders(), credentials: "include"
            }));
            setNotice("Deposit link sent again by email and text.");
            await refreshCurrentView();
        } catch (reason) { setError(reason instanceof Error ? reason.message : "That did not work. Try again."); }
        finally { setActionLoading(null); }
    };

    const openNoShow = (appointment: Appointment) => {
        const savedDecision = appointment.noShowFee?.feeDecision;
        const initialDecision = savedDecision === "ACTIVE" || savedDecision === "ADJUSTED" || savedDecision === "WAIVED"
            ? savedDecision : appointment.noShowFee?.automaticChargeAllowed ? "ACTIVE" : "WAIVED";
        setAction({ kind: "no-show", appointment });
        setActionNotes(appointment.noShowFee?.adminNote || "");
        setConfirmOverdue(false);
        setNoShowDecision(initialDecision);
        setAdjustedFee(appointment.noShowFee?.feeDecision === "ADJUSTED"
            ? (appointment.noShowFee.totalFeeCents / 100).toFixed(2) : "");
        setNoShowResult(appointment.status === "NO_SHOW" && appointment.noShowFee ? appointment.noShowFee : null);
        setError(null);
    };

    const submitAction = async () => {
        if (!action) return;
        const notes = actionNotes.trim();
        if ((action.kind === "deny" || action.kind === "cancel") && !notes) {
            setError(`Enter a reason for ${action.kind === "deny" ? "denying" : "cancelling"} this appointment.`);
            return;
        }
        setActionLoading(action.appointment.id);
        setError(null);
        setNotice(null);
        try {
            const noShow = action.kind === "no-show";
            const retryNoShow = noShow && action.appointment.status === "NO_SHOW"
                && action.appointment.noShowFee?.paymentStatus === "FAILED";
            const adjustedCents = noShowDecision === "ADJUSTED" && /^\d+(\.\d{1,2})?$/.test(adjustedFee)
                ? Math.round(Number(adjustedFee) * 100) : undefined;
            if (noShowDecision === "ADJUSTED" && (adjustedCents === undefined
                || adjustedCents < (noShowPreview?.depositCreditCents || 0)
                || adjustedCents > (noShowPreview?.scheduledServicePriceCents || 0))) {
                throw new Error(`Enter a fee between ${formatCents(noShowPreview?.depositCreditCents || 0)} and ${formatCents(noShowPreview?.scheduledServicePriceCents || 0)}.`);
            }
            const result = await readResponse(await fetch(retryNoShow
                ? `${API_BASE_URL}/api/appointments/${action.appointment.id}/no-show/retry`
                : `${API_BASE_URL}/api/appointments/${action.appointment.id}/${action.kind}`, {
                method: noShow ? "POST" : "PUT",
                headers: authHeaders(),
                ...(retryNoShow ? { body: JSON.stringify({ confirmOverdue }) } : { body: JSON.stringify(noShow
                    ? { adminNote: notes, confirmOverdue, feeDecision: noShowDecision, adjustedTotalFeeCents: adjustedCents }
                    : { adminNotes: notes }) })
            }));
            setNotice({
                approve: "Approved. The deposit is being charged now.",
                deny: "Appointment denied. Any deposit hold is being released.",
                complete: "Appointment marked as completed.",
                cancel: "Appointment cancelled. Any deposit hold is being released.",
                "no-show": result.paymentStatus === "PAID"
                    ? `No-show recorded and ${formatCents(result.amountToChargeCents)} charged.`
                    : `No-show recorded. Card charge: ${String(result.paymentStatus).toLowerCase()}.`
            }[action.kind]);
            if (noShow) {
                setNoShowResult(result as NoShowFee);
                setAction(current => current ? { ...current, appointment: { ...current.appointment, status: "NO_SHOW", noShowFee: result as NoShowFee } } : null);
            } else {
                setAction(null);
                setActionNotes("");
                setConfirmOverdue(false);
                setSelectedAppointment(null);
            }
            await fetchAppointments();
            if (activeCalendarRange) await fetchCalendarRange(activeCalendarRange);
        } catch (err) {
            setError(err instanceof Error ? err.message : "The appointment could not be updated. Try again.");
        } finally {
            setActionLoading(null);
        }
    };

    const retryPayment = async (appointment: Appointment, kind: "capture" | "release") => {
        if (!appointment.paymentIntentId) return;
        setActionLoading(appointment.id);
        setError(null);
        try {
            const url = kind === "capture"
                ? `${API_BASE_URL}/api/payments/capture`
                : `${API_BASE_URL}/api/payments/cancel/${appointment.paymentIntentId}`;
            await readResponse(await fetch(url, {
                method: "POST",
                headers: authHeaders(),
                ...(kind === "capture" ? { body: JSON.stringify({ paymentIntentId: appointment.paymentIntentId }) } : {})
            }));
            setNotice(kind === "capture" ? "Deposit charged." : "Deposit hold released.");
            await fetchAppointments();
            if (activeCalendarRange) await fetchCalendarRange(activeCalendarRange);
        } catch (err) {
            setError(err instanceof Error ? err.message : "The payment could not be updated. Try again.");
        } finally {
            setActionLoading(null);
        }
    };

    const retryNotification = async (appointment: Appointment) => {
        setActionLoading(appointment.id);
        setError(null);
        try {
            await readResponse(await fetch(`${API_BASE_URL}/api/appointments/${appointment.id}/retry-notification`, {
                method: "POST", headers: authHeaders()
            }));
            setNotice("Message sent to the customer again.");
            await fetchAppointments();
        } catch (err) {
            setError(err instanceof Error ? err.message : "The message could not be sent. Try again.");
        } finally {
            setActionLoading(null);
        }
    };

    useEffect(() => {
        if (!selectedAppointment) return;
        const latest = [...appointments, ...calendarAppointments].find(item => item.id === selectedAppointment.id);
        if (latest && latest !== selectedAppointment) setSelectedAppointment(latest);
    }, [appointments, calendarAppointments, selectedAppointment]);

    useEffect(() => { if (action) setError(null); }, [action?.appointment.id, action?.kind]);

    useEffect(() => {
        const captureInProgress = appointments.some(item => item.status === "PENDING" && Boolean(item.approvedAt));
        if (!captureInProgress) return;
        const timer = window.setInterval(() => void fetchAppointments(), 3000);
        return () => window.clearInterval(timer);
    }, [appointments, fetchAppointments]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 6000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    const noShowPreview = action?.kind === "no-show" ? action.appointment.noShowFee : undefined;
    const validAdjustedFee = /^\d+(\.\d{1,2})?$/.test(adjustedFee);
    const chosenNoShowTotal = noShowDecision === "WAIVED" ? 0
        : noShowDecision === "ADJUSTED" && validAdjustedFee
            ? Math.round(Number(adjustedFee) * 100)
            : noShowPreview?.totalFeeCents || 0;
    const chosenDepositCredit = Math.min(chosenNoShowTotal, noShowPreview?.depositCreditCents || 0);
    const chosenCharge = Math.max(0, chosenNoShowTotal - chosenDepositCredit);
    const adjustedFeeInvalid = noShowDecision === "ADJUSTED" && (!validAdjustedFee
        || chosenNoShowTotal < (noShowPreview?.depositCreditCents || 0)
        || chosenNoShowTotal > (noShowPreview?.scheduledServicePriceCents || 0));

    const start = (kind: ActionKind, appointment: Appointment) => { setAction({ kind, appointment }); setActionNotes(""); };
    const openReschedule = (appointment: Appointment) => { setRescheduleAppointment(appointment); setRescheduleReason(""); setError(null); };
    const refreshAll = async () => {
        await fetchAppointments();
        if (activeCalendarRange) await fetchCalendarRange(activeCalendarRange);
    };
    const reasonRequired = action?.kind === "deny" || action?.kind === "cancel";
    const noShowSettled = action?.kind === "no-show" && (noShowResult?.paymentStatus === "PAID" || noShowResult?.paymentStatus === "PROCESSING");
    const closeAction = () => { setAction(null); setNoShowResult(null); };
    const dialogOpen = Boolean(action || rescheduleAppointment);

    /** What can be done with an appointment right now. The computer list and the phone cards share it. */
    const factsOf = (appointment: Appointment) => {
        const past = isPast(appointment);
        const busy = actionLoading === appointment.id;
        const overdue = appointment.status === "PENDING" && past;
        const captureProcessing = appointment.status === "PENDING" && Boolean(appointment.approvedAt);
        const openRequest = appointment.status === "PENDING" && !captureProcessing;
        const checkoutReady = appointment.status === "APPROVED" && past;
        const noShowTooEarly = (salonDate(appointment.noShowFee?.eligibleAt)?.getTime() ?? 0) > centralNow().getTime();
        const expiryHours = appointment.paymentAuthorizationExpiresAt
            ? ((parseServerTime(appointment.paymentAuthorizationExpiresAt)?.getTime() ?? 0) - Date.now()) / 3_600_000
            : null;
        const noShowRetry = appointment.status === "NO_SHOW" && appointment.noShowFee?.paymentStatus === "FAILED";
        const cancellable = openRequest || appointment.status === "APPROVED";
        const hasMenu = cancellable || noShowRetry || hasNotificationIssue(appointment) || ["CAPTURE_FAILED", "CANCELLATION_FAILED"].includes(appointment.paymentStatus || "");
        const name = `${appointment.customer.firstName} ${appointment.customer.lastName}`;
        return { past, busy, overdue, openRequest, checkoutReady, noShowTooEarly, expiryHours, noShowRetry, cancellable, hasMenu, name };
    };

    const waitingNote = (appointment: Appointment) => {
        const { openRequest, overdue } = factsOf(appointment);
        return awaitingOwnerDeposit(appointment)
            ? <p className="mt-1 text-xs text-warning">Waiting for the customer to pay the deposit{appointment.depositLinkExpiresAt ? `. The link ends ${formatSalonDateTime(appointment.depositLinkExpiresAt)}` : ""}.</p>
            : openRequest && !canApprove(appointment) && !overdue && <p className="mt-1 text-xs text-warning">You can approve this once the deposit is on hold.</p>;
    };
    const paymentNotes = (appointment: Appointment) => {
        const { expiryHours } = factsOf(appointment);
        return <>
            {appointment.paymentAuthorizationExpiresAt && ["AUTHORIZED", "CAPTURED"].includes(appointment.paymentStatus || "") && <p className={cn("mt-1 text-xs", expiryHours !== null && expiryHours < 24 ? "text-error" : "text-warning")}>Deposit hold {expiryHours !== null && expiryHours < 24 ? "ends in less than 24 hours" : `ends ${formatServerTime(appointment.paymentAuthorizationExpiresAt)}`}</p>}
            {waitingNote(appointment)}
        </>;
    };

    const moreActions = (appointment: Appointment) => {
        const { busy, checkoutReady, noShowTooEarly, noShowRetry, openRequest, cancellable } = factsOf(appointment);
        return <>
            {canReschedule(appointment) && <AdminMenuItem disabled={busy} onClick={() => openReschedule(appointment)}>Reschedule</AdminMenuItem>}
            {awaitingOwnerDeposit(appointment) && <AdminMenuItem disabled={busy} onClick={() => void resendOwnerDepositLink(appointment)}>Resend deposit link</AdminMenuItem>}
            {hasNotificationIssue(appointment) && <AdminMenuItem disabled={busy} onClick={() => void retryNotification(appointment)}>Resend message</AdminMenuItem>}
            {appointment.paymentStatus === "CAPTURE_FAILED" && <AdminMenuItem disabled={busy} onClick={() => void retryPayment(appointment, "capture")}>Try the deposit charge again</AdminMenuItem>}
            {appointment.paymentStatus === "CANCELLATION_FAILED" && <AdminMenuItem disabled={busy} onClick={() => void retryPayment(appointment, "release")}>Try the deposit release again</AdminMenuItem>}
            {checkoutReady && appointment.noShowFee && <AdminMenuItem disabled={noShowTooEarly} title={noShowTooEarly ? `Available after ${formatSalonDateTime(appointment.noShowFee.eligibleAt)}` : undefined} onClick={() => openNoShow(appointment)}>Record a no-show</AdminMenuItem>}
            {noShowRetry && <AdminMenuItem onClick={() => openNoShow(appointment)}>Try the no-show charge again</AdminMenuItem>}
            {openRequest && <AdminMenuItem danger disabled={busy} onClick={() => start("deny", appointment)}>Deny request</AdminMenuItem>}
            {cancellable && <AdminMenuItem danger onClick={() => start("cancel", appointment)}>Cancel appointment</AdminMenuItem>}
        </>;
    };

    const appointmentRow = (appointment: Appointment, withDay = false) => {
        const { past, busy, checkoutReady, hasMenu, name } = factsOf(appointment);
        const options = [appointment.selectedSize, appointment.selectedLength, foundationOf(appointment), servicePrice(appointment.price)?.replace(/\.00$/, "")].filter(Boolean).join(" · ");
        const statuses = rowStatuses(appointment, { past, canApprove: canApprove(appointment) });
        const note = appointment.notes?.trim();

        return <li key={appointment.id} className="@container">
            <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)] items-center gap-x-5 gap-y-3 px-5 py-[0.9375rem] @min-[52rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_18.5rem]">
                <div className="flex min-w-0 gap-[1.125rem] self-start">
                    <p className="w-[4.375rem] shrink-0 whitespace-nowrap font-semibold leading-[1.375rem]">{formatSalonTime(appointment.appointmentDateTime)}</p>
                    <div className="min-w-0">
                        <h3 className="text-base font-semibold leading-[1.375rem] [overflow-wrap:anywhere]">{name}</h3>
                        {withDay && <p className="mt-px font-medium">{dayLabel(dayOf(appointment), today)}</p>}
                        <a href={`tel:${appointment.customer.phoneNumber}`} className="mt-px block w-fit whitespace-nowrap text-soft hover:underline">{appointment.customer.phoneNumber}</a>
                        {statuses.length > 0 && <div className="mt-[0.4375rem] flex flex-wrap gap-1.5">{statuses.map(({ label, tone }) => <AdminBadge key={label} tone={tone}>{label}</AdminBadge>)}</div>}
                    </div>
                </div>
                <div className="min-w-0 self-start">
                    <p className="font-medium leading-[1.375rem]">{serviceOf(appointment)}</p>
                    {options && <p className="mt-px text-soft">{options}</p>}
                    {note && <RowNote appointment={appointment} note={note} />}
                </div>
                <div className="col-span-2 flex flex-wrap items-center justify-end gap-2 @min-[52rem]:col-span-1">
                    {canApprove(appointment) && <AdminButton variant="primary" disabled={busy} onClick={() => start("approve", appointment)}>Approve</AdminButton>}
                    {checkoutReady && <AdminButton variant="primary" onClick={() => setCheckoutAppointment(appointment)}>Checkout</AdminButton>}
                    {hasNotificationIssue(appointment) && <AdminButton loading={busy} onClick={() => void retryNotification(appointment)}>Resend message</AdminButton>}
                    <AdminButton aria-label={`Details for ${name}`} onClick={() => setSelectedAppointment(appointment)}>Details</AdminButton>
                    {hasMenu ? <AdminMenu label={`More actions for ${name}`}>
                        {moreActions(appointment)}
                    </AdminMenu> : <span aria-hidden="true" className="w-10" />}
                </div>
            </div>
        </li>;
    };

    /** The one button a phone shows. Everything else is in the opened appointment. */
    const mainAction = (appointment: Appointment, full = false) => {
        const { busy, checkoutReady, name } = factsOf(appointment);
        const label = (text: string) => full ? undefined : `${text} for ${name}`;
        const className = full ? "flex-1" : undefined;
        if (canApprove(appointment)) return <AdminButton variant="primary" className={className} disabled={busy} aria-label={label("Approve")} onClick={() => start("approve", appointment)}>Approve</AdminButton>;
        if (checkoutReady) return <AdminButton variant="primary" className={className} aria-label={label("Checkout")} onClick={() => setCheckoutAppointment(appointment)}>Checkout</AdminButton>;
        if (hasNotificationIssue(appointment)) return <AdminButton variant="primary" className={className} loading={busy} aria-label={label("Resend message")} onClick={() => void retryNotification(appointment)}>{full ? "Resend message" : "Resend"}</AdminButton>;
        if (full && canReschedule(appointment)) return <AdminButton className={className} disabled={busy} onClick={() => openReschedule(appointment)}>Reschedule</AdminButton>;
        return null;
    };
    const phoneStatuses = (appointment: Appointment) => cardStatuses(appointment, { past: isPast(appointment), canApprove: canApprove(appointment) });
    const phoneCard = (appointment: Appointment, withDay = false) => <PhoneAppointmentCard key={appointment.id} appointment={appointment} service={serviceOf(appointment)} statuses={phoneStatuses(appointment)} day={withDay ? dayLabel(dayOf(appointment), today) : undefined} action={mainAction(appointment)} onOpen={() => setSelectedAppointment(appointment)} />;
    const closeDetails = () => { setSelectedAppointment(null); setActionsOpen(false); };

    const byDay = sort === "appointment-asc" || sort === "appointment-desc";
    const filtered = detail !== "ALL" || (viewMode === "list" && sort !== usualSort(workflow));
    const detailSelect = <select aria-label="Show appointments" value={detail} onChange={event => { setDetail(event.target.value as DetailFilter); setPage(0); }} className="admin-input">
        {DETAIL_OPTIONS[workflow].map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>;
    const sortSelect = <select aria-label="Sort appointments" value={sort} onChange={event => { setSort(event.target.value as SortChoice); setPage(0); }} className="admin-input">
        <option value="appointment-asc">Soonest first</option>
        <option value="appointment-desc">Latest first</option>
        <option value="requested-desc">Newest request first</option>
        <option value="payment">Payment status</option>
    </select>;

    return (
        <AdminPage className={cn(phone && "admin-page-phone")}>
            {phone ? <div>
                <h1 className="sr-only">Appointments</h1>
                <div className="flex items-center gap-0.5">
                    <AdminButton variant="primary" aria-label="New appointment" onClick={() => setCreateOpen(true)} className="mr-auto"><Plus />New</AdminButton>
                    {viewMode === "list" && <AdminIconButton label={searchOpen ? "Close search" : "Search"} ghost aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); if (query) { setQuery(""); setPage(0); } }} className={cn(searchOpen && "bg-fill text-ink")}><Search /></AdminIconButton>}
                    <AdminIconButton label={filtered ? "Filter and sort, in use" : "Filter and sort"} ghost onClick={() => setFiltersOpen(true)} className="relative"><ListFilter />{filtered && <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-full bg-strong" />}</AdminIconButton>
                    <AdminIconButton label={viewMode === "list" ? "Show calendar" : "Show list"} ghost onClick={() => setViewMode(viewMode === "list" ? "calendar" : "list")} className="-mr-2">{viewMode === "list" ? <CalendarDays /> : <List />}</AdminIconButton>
                </div>
                {searchOpen && viewMode === "list" && <AdminSearch autoFocus label="Search by name, email or phone" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} className="mt-2" />}
                <AdminTabs label="Appointment groups" className="admin-tabs-fit mt-1" value={workflow} onChange={changeWorkflow} tabs={WORKFLOW_VIEWS.map(item => ({ value: item.value, label: item.value === "NEEDS_ACTION" ? "Action" : item.label, count: item.value === "HISTORY" ? undefined : workflowCounts[item.value] ?? 0 }))} />
                {detail !== "ALL" && <p className="mt-1 flex items-center justify-between gap-3 text-soft"><span>Only showing: {DETAIL_OPTIONS[workflow].find(item => item.value === detail)?.label}</span><button type="button" className="admin-text-action shrink-0" onClick={() => { setDetail("ALL"); setPage(0); }}>Show all</button></p>}
            </div> : <>
                <AdminPageHeader title="Appointments" meta={updatedAt(lastUpdated)} actions={<>
                    <AdminSegmented label="Show as" value={viewMode} onChange={setViewMode} options={[{ value: "list", label: "List", icon: <List /> }, { value: "calendar", label: "Calendar", icon: <CalendarDays /> }]} />
                    <AdminRefresh loading={loading || calendarLoading} onClick={() => void refreshCurrentView()} />
                    <AdminButton variant="primary" onClick={() => setCreateOpen(true)}><Plus />New appointment</AdminButton>
                </>} />

                <AdminTabs label="Appointment groups" value={workflow} onChange={changeWorkflow} tabs={WORKFLOW_VIEWS.map(item => ({ value: item.value, label: item.label, count: workflowCounts[item.value] ?? 0 }))} />

                <div>
                    <div className="admin-toolbar">
                        {viewMode === "list" && <AdminSearch label="Search by name, email or phone" value={query} onChange={event => setQuery(event.target.value)} />}
                        {detailSelect}
                        {viewMode === "list" && sortSelect}
                    </div>
                </div>
            </>}

            {((error && !dialogOpen) || notice) && <div className="space-y-2 max-sm:sticky max-sm:top-2 max-sm:z-20">
                {error && !dialogOpen && <AdminAlert tone="error" onDismiss={() => setError(null)}>{error}</AdminAlert>}
                {notice && <AdminAlert tone="success" onDismiss={() => setNotice(null)}>{notice}</AdminAlert>}
            </div>}

            {viewMode === "calendar" ? phone ? <PhoneCalendar appointments={calendarAppointments} today={today} busy={calendarLoading} onRangeChange={handleCalendarRange} renderCard={item => phoneCard(item)} /> : (
                <div aria-busy={calendarLoading} className={cn("transition-opacity", calendarLoading && "opacity-60")}>
                    <CalendarView appointments={calendarAppointments} onAppointmentClick={setSelectedAppointment} onRangeChange={handleCalendarRange} />
                </div>
            ) : <>
                {appointments.length > 0 ? <div aria-busy={loading} className={cn("transition-opacity", loading && "opacity-60")}>
                    {phone ? byDay ? <PhoneDayGroups appointments={appointments} today={today} renderCard={item => phoneCard(item)} />
                        : <div className="space-y-2">{appointments.map(item => phoneCard(item, true))}</div>
                        : byDay ? groupByDay(appointments).map(([day, items]) => <section key={day} className="not-first:mt-[1.375rem]">
                            <h2 className="admin-subtitle mb-2">{dayLabel(day, today)}</h2>
                            <AdminCard><ul className="divide-y divide-line">{items.map(item => appointmentRow(item))}</ul></AdminCard>
                        </section>)
                            : <AdminCard><ul className="divide-y divide-line">{appointments.map(item => appointmentRow(item, true))}</ul></AdminCard>}
                </div> : (loading || !error) && <AdminCard aria-busy={loading}>
                    {loading ? <AdminLoading label="Loading appointments…" />
                        : <AdminEmptyState icon={<Calendar />} title={query || detail !== "ALL" ? "No appointments found" : workflow === "NEEDS_ACTION" ? "Nothing needs your attention" : "No appointments here"} description={query || detail !== "ALL" ? "Try a different search or filter." : "Appointments will appear here when there are some."} />}
                </AdminCard>}
                {appointments.length > 0 && <AdminPagination label="Appointment pages" page={page} totalPages={totalPages} summary={plural(totalElements, "appointment")} disabled={loading} onChange={setPage} />}
            </>}

            {phone && <p className="admin-meta flex items-center justify-center gap-1.5">{lastUpdated && <>{updatedAt(lastUpdated)} · </>}<button type="button" className="admin-text-action" disabled={loading || calendarLoading} onClick={() => void refreshCurrentView()}>Refresh</button></p>}

            {filtersOpen && <AdminDialog size="sm" title="Filter and sort" onClose={() => setFiltersOpen(false)} bodyClassName="space-y-4" footer={<div className="flex gap-2 *:flex-1">
                <AdminButton disabled={!filtered} onClick={() => { setDetail("ALL"); setSort(usualSort(workflow)); setPage(0); }}>Reset</AdminButton>
                <AdminButton variant="primary" onClick={() => setFiltersOpen(false)}>Show</AdminButton>
            </div>}>
                <AdminField label="Show">{detailSelect}</AdminField>
                {viewMode === "list" && <AdminField label="Sort by">{sortSelect}</AdminField>}
            </AdminDialog>}

            {createOpen && <OwnerAppointmentModal
                onClose={() => setCreateOpen(false)}
                onCreated={async () => { setNotice("Appointment created. The customer is being notified by email and text."); await refreshCurrentView(); }}
            />}

            {rescheduleAppointment && <AdminDialog size="lg" title="Reschedule appointment" description={`${rescheduleAppointment.customer.firstName} ${rescheduleAppointment.customer.lastName} · ${serviceOf(rescheduleAppointment)}`} busy={actionLoading !== null} onClose={() => { setRescheduleAppointment(null); setRescheduleReason(""); }} bodyClassName="space-y-5">
                {error && <AdminAlert tone="error">{error}</AdminAlert>}
                <ManageAvailabilityPicker appointmentId={rescheduleAppointment.id} currentAppointmentDateTime={rescheduleAppointment.appointmentDateTime} busy={actionLoading === rescheduleAppointment.id} onClose={() => setRescheduleAppointment(null)} onConfirm={submitReschedule} confirmLabel="Reschedule" reviewNotice="The customer will be notified right away. The service, price and deposit stay the same." compact />
                <AdminField label="Reason" optional hint={`Saved in the appointment history. ${rescheduleReason.length}/500`}><textarea value={rescheduleReason} maxLength={500} rows={2} onChange={event => setRescheduleReason(event.target.value)} className="admin-input" /></AdminField>
            </AdminDialog>}

            {checkoutAppointment && <AppointmentCheckoutDialog
                appointmentId={checkoutAppointment.id}
                onClose={() => setCheckoutAppointment(null)}
                onChanged={refreshAll}
                onComplete={() => {
                    const appointment = checkoutAppointment;
                    setCheckoutAppointment(null);
                    start("complete", appointment);
                }}
                onNoShow={() => {
                    const appointment = checkoutAppointment;
                    setCheckoutAppointment(null);
                    openNoShow(appointment);
                }}
                onCancel={() => {
                    const appointment = checkoutAppointment;
                    setCheckoutAppointment(null);
                    start("cancel", appointment);
                }}
            />}

            {selectedAppointment && <AppointmentDialog appointment={selectedAppointment} today={today} waitingNote={waitingNote(selectedAppointment)} onClose={closeDetails}
                onApprove={canApprove(selectedAppointment) ? () => { setSelectedAppointment(null); start("approve", selectedAppointment); } : undefined}
                onDeny={selectedAppointment.status === "PENDING" && !selectedAppointment.approvedAt ? () => { setSelectedAppointment(null); start("deny", selectedAppointment); } : undefined}
                statuses={cardStatuses(selectedAppointment, { past: isPast(selectedAppointment), canApprove: canApprove(selectedAppointment) })}
                phone={phone ? {
                    paymentNotes: paymentNotes(selectedAppointment),
                    // Every action opens its own window or shows its result on the page, so the details close first.
                    footer: (mainAction(selectedAppointment) || factsOf(selectedAppointment).hasMenu) && <div className="flex gap-2">
                        <div className="flex flex-1" onClick={event => { if ((event.target as HTMLElement).closest("button")) closeDetails(); }}>{mainAction(selectedAppointment, true) ?? <AdminButton className="flex-1" onClick={closeDetails}>Close</AdminButton>}</div>
                        {factsOf(selectedAppointment).hasMenu && <AdminIconButton label="More actions" onClick={() => setActionsOpen(true)}><Ellipsis /></AdminIconButton>}
                    </div>
                } : undefined} />}

            {phone && selectedAppointment && actionsOpen && <AdminDialog size="sm" title="More actions" description={factsOf(selectedAppointment).name} onClose={() => setActionsOpen(false)}>
                <div className="admin-menu-list" role="menu" aria-label="More actions" onClick={event => { if ((event.target as HTMLElement).closest("button")) closeDetails(); }}>{moreActions(selectedAppointment)}</div>
            </AdminDialog>}

            {action && <AdminDialog size={action.kind === "no-show" ? "md" : "sm"} title={ACTION_TEXT[action.kind].title} description={`${action.appointment.customer.firstName} ${action.appointment.customer.lastName} · ${formatSalonDateTime(action.appointment.appointmentDateTime)}`} busy={actionLoading !== null} onClose={closeAction} bodyClassName="space-y-4" footer={<>
                <AdminButton disabled={actionLoading !== null} onClick={closeAction}>{noShowResult ? "Close" : "Go back"}</AdminButton>
                {!noShowSettled && <AdminButton variant={reasonRequired || action.kind === "no-show" ? "danger-solid" : "primary"} loading={actionLoading === action.appointment.id}
                    disabled={adjustedFeeInvalid || (reasonRequired && !actionNotes.trim()) || (action.kind === "no-show" && noShowDecision !== "WAIVED" && Boolean(action.appointment.noShowFee?.overdueConfirmationRequired) && !confirmOverdue)}
                    onClick={() => void submitAction()}>{action.kind !== "no-show" ? ACTION_TEXT[action.kind].confirm
                        : noShowResult?.paymentStatus === "FAILED" ? `Try again: charge ${formatCents(noShowResult.amountToChargeCents)}`
                            : noShowDecision === "WAIVED" ? "Record no-show, no fee" : `Record no-show and charge ${formatCents(chosenCharge)}`}</AdminButton>}
            </>}>
                {error && <AdminAlert tone="error">{error}</AdminAlert>}
                {action.kind === "approve" && action.appointment.paymentStatus === "AUTHORIZED" && <AdminAlert>The deposit on hold will be charged when you approve.</AdminAlert>}
                {action.kind === "cancel" && action.appointment.paymentStatus === "CAPTURED" && <AdminAlert tone="warning">The deposit has already been charged and is not refunded automatically. Refund it in Stripe if you need to.</AdminAlert>}

                {action.kind === "no-show" && noShowPreview && <>
                    {!noShowResult && <fieldset>
                        <legend className="admin-label">No-show fee</legend>
                        <AdminSegmented className="flex" label="No-show fee" value={noShowDecision} onChange={setNoShowDecision} options={[
                            { value: "ACTIVE", label: "Standard fee", disabled: !noShowPreview.automaticChargeAllowed },
                            { value: "ADJUSTED", label: "Other amount", disabled: !noShowPreview.automaticChargeAllowed },
                            { value: "WAIVED", label: "No fee" }
                        ]} />
                        {!noShowPreview.automaticChargeAllowed && <p className="admin-helper">The card can’t be charged automatically, so only “No fee” is available.</p>}
                    </fieldset>}
                    {!noShowResult && noShowDecision === "ADJUSTED" && <AdminField label="Total fee in dollars" required error={adjustedFee && adjustedFeeInvalid ? `Enter an amount between ${formatCents(noShowPreview.depositCreditCents)} and ${formatCents(noShowPreview.scheduledServicePriceCents)}.` : undefined}>
                        <input inputMode="decimal" value={adjustedFee} aria-invalid={Boolean(adjustedFee) && adjustedFeeInvalid} onChange={event => setAdjustedFee(event.target.value.replace(/[^0-9.]/g, ""))} className="admin-input" />
                    </AdminField>}
                    <div className="rounded-md bg-subtle p-4">
                        <AdminSums rows={[
                            ["Service price", formatCents(noShowPreview.scheduledServicePriceCents)],
                            [noShowDecision === "ADJUSTED" ? "No-show fee" : noShowDecision === "WAIVED" ? "No-show fee, waived" : "No-show fee, 60% of the price", formatCents(chosenNoShowTotal)],
                            ["Deposit already paid", `−${formatCents(chosenDepositCredit)}`]
                        ]} total={["Left to charge", formatCents(chosenCharge)]} />
                        <p className="admin-meta mt-3">The deposit counts toward the fee. It is not added on top.</p>
                    </div>
                    {!noShowResult && <div className="text-soft">
                        <p>{noShowDecision === "WAIVED" ? "The card will not be charged." : `${formatCents(chosenCharge)} will be charged right away to the saved ${noShowPreview.paymentMethodBrand || "card"} ending in ${noShowPreview.paymentMethodLast4 || "••••"}.`}</p>
                        <p className="admin-meta mt-1">{noShowPreview.consentRecordedAt ? `The customer agreed to this on ${formatSalonDateTime(noShowPreview.consentRecordedAt)}.` : "There is no record of the customer agreeing to this charge."} Automatic charging ends {formatSalonDateTime(noShowPreview.automaticChargeDeadlineAt)}.</p>
                    </div>}
                    {noShowDecision !== "WAIVED" && noShowPreview.overdueConfirmationRequired && (!noShowResult || noShowResult.paymentStatus === "FAILED") && <label className="admin-alert admin-alert-warning cursor-pointer"><input type="checkbox" className="mt-0.5" checked={confirmOverdue} onChange={event => setConfirmOverdue(event.target.checked)} /><span>It has been more than 24 hours. I confirm the customer missed the appointment and did not cancel.</span></label>}
                    {noShowResult && <>
                        <AdminAlert tone={noShowResult.paymentStatus === "PAID" || noShowResult.feeDecision === "WAIVED" ? "success" : noShowResult.paymentStatus === "FAILED" ? "error" : "info"}>
                            {noShowResult.feeDecision === "WAIVED" ? "No-show recorded. The fee was waived." : noShowResult.paymentStatus === "PAID" ? "The charge went through. The receipt and no-show notice are being emailed." : noShowResult.paymentStatus === "FAILED" ? `The charge did not go through.${noShowResult.failureMessage ? ` ${noShowResult.failureMessage}` : ""}` : "The charge is processing."}
                        </AdminAlert>
                        <AdminSums rows={[
                            [noShowResult.paymentStatus === "PAID" ? "Charged" : "Amount", formatCents(noShowResult.amountToChargeCents)],
                            ["Charge attempts", noShowResult.chargeAttemptCount || 0],
                            ["Online booking for this customer", noShowResult.bookingRestricted ? "Blocked" : "Allowed"]
                        ]} />
                    </>}
                </>}

                {!(action.kind === "no-show" && noShowResult) && <AdminField label={ACTION_TEXT[action.kind].note} required={reasonRequired} optional={!reasonRequired} hint={`${actionNotes.length}/500`}>
                    <textarea autoFocus={action.kind !== "no-show"} value={actionNotes} maxLength={500} rows={3} onChange={event => setActionNotes(event.target.value)} className="admin-input" />
                </AdminField>}
            </AdminDialog>}
        </AdminPage>
    );
}

const SheetFold = ({ title, value, children }: { title: string; value?: string; children: ReactNode }) => <details className="admin-sheet-fold"><summary>{title}{value && <span className="ml-auto mr-2 min-w-0 truncate pl-4 font-normal text-soft">{value}</span>}<ChevronDown className="size-4 shrink-0 text-faint" aria-hidden="true" /></summary><div>{children}</div></details>;

/** One line of the details: an icon, the main thing, and a smaller line under it. */
const DetailLine = ({ icon, className, children }: { icon: ReactNode; className?: string; children: ReactNode }) => <div className={cn("flex gap-3.5 py-3 [&>svg]:mt-0.5 [&>svg]:size-[1.0625rem] [&>svg]:shrink-0", className)}>{icon}<div className="min-w-0 [overflow-wrap:anywhere]">{children}</div></div>;

function AppointmentDialog({ appointment, statuses, today, waitingNote, onClose, onApprove, onDeny, phone }: {
    appointment: Appointment; statuses: { label: string; tone: Tone }[]; today: string; waitingNote: ReactNode; onClose: () => void; onApprove?: () => void; onDeny?: () => void;
    /** Given on phones, where the details open from the bottom and hold the actions. */
    phone?: { paymentNotes: ReactNode; footer: ReactNode };
}) {
    const [events, setEvents] = useState<{ id: number; eventType: string; appointmentStatus: string; paymentStatus?: string; actorName?: string; reason?: string; createdAt: string }[]>([]);
    const [eventsLoading, setEventsLoading] = useState(true);
    const [eventsError, setEventsError] = useState("");
    const [agreementLoading, setAgreementLoading] = useState(false);
    const [agreementError, setAgreementError] = useState("");
    const [staff, setStaff] = useState<{id:number;firstName:string;lastName:string;active:boolean;status:string;serviceIds:number[]}[]>([]);
    const [assignedStaffId, setAssignedStaffId] = useState(appointment.assignedStaffId ? String(appointment.assignedStaffId) : "");
    const [assignmentMessage, setAssignmentMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
    const [assignmentLoading, setAssignmentLoading] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const load = async () => {
            setEventsLoading(true);
            setEventsError("");
            try {
                const token = getAuthToken();
                const response = await fetch(`${API_BASE_URL}/api/appointments/${appointment.id}/events`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                    cache: "no-store",
                    signal: controller.signal
                });
                const body = await response.json().catch(() => null);
                if (!response.ok) throw new Error(body?.error || "The history could not be loaded.");
                setEvents(Array.isArray(body) ? body : []);
            } catch (error) {
                if (!controller.signal.aborted) setEventsError(error instanceof Error ? error.message : "The history could not be loaded.");
            } finally {
                if (!controller.signal.aborted) setEventsLoading(false);
            }
        };
        void load();
        return () => controller.abort();
    }, [appointment.id]);

    useEffect(() => {
        const token=getAuthToken();
        fetch(`${API_BASE_URL}/api/admin/staff`, {headers:token?{Authorization:`Bearer ${token}`}:{}, cache:"no-store"})
            .then(async response => response.ok ? response.json() : Promise.reject(new Error("Employees could not be loaded")))
            .then(body => setStaff(Array.isArray(body) ? body : [])).catch(() => setStaff([]));
    }, []);

    const saveAssignment = async () => {
        setAssignmentLoading(true); setAssignmentMessage(null);
        try {
            const token=getAuthToken();
            const response=await fetch(`${API_BASE_URL}/api/admin/staff/appointments/${appointment.id}/assignment`, {method:"PUT",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({staffId:assignedStaffId?Number(assignedStaffId):null})});
            const body=await response.json().catch(()=>null); if(!response.ok) throw new Error(body?.error||body?.message||"The employee could not be saved. Try again.");
            appointment.assignedStaffId=body.assignedStaffId; appointment.assignedStaffName=body.assignedStaffName;
            setAssignmentMessage({ tone: "success", text: body.assignedStaffName ? `Assigned to ${body.assignedStaffName}.` : "No employee is assigned now." });
        } catch(reason) { setAssignmentMessage({ tone: "error", text: reason instanceof Error ? reason.message : "The employee could not be saved. Try again." }); }
        finally { setAssignmentLoading(false); }
    };

    const openAgreement = async () => {
        setAgreementLoading(true); setAgreementError("");
        try {
            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/appointments/${appointment.id}/agreement.pdf`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
            if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || body.message || "The agreement could not be opened. Try again."); }
            const url = URL.createObjectURL(await response.blob());
            window.open(url, "_blank", "noopener,noreferrer");
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (reason) { setAgreementError(reason instanceof Error ? reason.message : "The agreement could not be opened. Try again."); }
        finally { setAgreementLoading(false); }
    };

    const { customer } = appointment;
    const contact: [string, ReactNode][] = [
        ["Email", <a key="email" href={`mailto:${customer.email}`} className="hover:underline">{customer.email}</a>],
        ["Phone", <a key="phone" href={`tel:${customer.phoneNumber}`} className="hover:underline">{customer.phoneNumber}</a>],
        ["Changes made online", `${appointment.selfServiceChangeCount ?? 0} of 1`],
        ...(appointment.lastSelfServiceChangeAt ? [["Last online change", formatSalonDateTime(appointment.lastSelfServiceChangeAt)] as [string, string]] : [])
    ];
    const notes = ([[appointment.bookingSource !== "OWNER" ? "Customer’s note" : "Note", appointment.notes?.trim()], ["Salon note", appointment.adminNotes?.trim()]] as const).filter(([, text]) => text);
    const changes = <>
        {appointment.rescheduledFromDateTime && <AdminAlert>Moved from {formatSalonDateTime(appointment.rescheduledFromDateTime)}.</AdminAlert>}
        {appointment.cancelledByCustomer && <AdminAlert tone="neutral">Cancelled by the customer. Reason: {appointment.customerCancellationReason || "none given"}</AdminAlert>}
    </>;
    const employee = <>
            <AdminField label="Assigned employee" hint="Their hours and other appointments are checked when you save.">
                <select value={assignedStaffId} onChange={event => { setAssignedStaffId(event.target.value); setAssignmentMessage(null); }} className="admin-input"><option value="">No one</option>{staff.filter(person => person.active && person.status === "ACTIVE").map(person => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}</select>
            </AdminField>
            <AdminButton className="mt-3" loading={assignmentLoading} onClick={() => void saveAssignment()}>Save employee</AdminButton>
            {assignmentMessage && <AdminAlert tone={assignmentMessage.tone} className="mt-3">{assignmentMessage.text}</AdminAlert>}
    </>;
    const agreementButton = <AdminButton loading={agreementLoading} onClick={() => void openAgreement()}>{!agreementLoading && <FileText />}Open PDF</AdminButton>;
    const agreementProblem = agreementError && <AdminAlert tone="error" className="mt-3">{agreementError}</AdminAlert>;
    const history = eventsLoading ? <AdminLoading label="Loading history…" className="py-6" /> : eventsError ? <AdminAlert tone="error" className="mt-3">{eventsError}</AdminAlert> : events.length === 0 ? <p className="mt-1 text-soft">Nothing recorded yet.</p> : <ol className="mt-3 space-y-3">{events.map(event => <li key={event.id}><p className="font-medium">{humanize(event.eventType)}</p><p className="admin-meta">{formatServerTime(event.createdAt)} · {event.actorName || "Customer or system"}</p>{event.reason && <p className="mt-0.5 whitespace-pre-wrap text-soft">{event.reason}</p>}</li>)}</ol>;

    if (phone) {
        const deposit = [appointment.depositAmount != null && formatCents(Number(appointment.depositAmount)), appointment.paymentStatus && paymentStatus(appointment.paymentStatus).label].filter(Boolean).join(" · ");
        const rows: [string, ReactNode][] = [
            ["Style", serviceOf(appointment)], ["Size", appointment.selectedSize], ["Length", appointment.selectedLength], ["Foundation", foundationOf(appointment)], ["Hair texture", appointment.selectedTexture],
            ["Ends", appointment.appointmentEndDateTime && formatSalonDateTime(appointment.appointmentEndDateTime)], ["Price", servicePrice(appointment.price)], ["Deposit", deposit], ["Requested", formatServerTime(appointment.createdAt)]
        ];
        return <AdminDialog size="md" title={`${customer.firstName} ${customer.lastName}`} description={formatSalonDateTime(appointment.appointmentDateTime)} onClose={onClose} footer={phone.footer || undefined}>
            <div className="space-y-1"><StatusLines statuses={statuses} /></div>
            {phone.paymentNotes}
            <div className="mt-3 grid grid-cols-2 gap-2">
                <a href={`tel:${customer.phoneNumber}`} className={adminUi.secondaryButton}><Phone aria-hidden="true" />Call</a>
                <a href={textLink(appointment)} className={adminUi.secondaryButton}><MessageSquare aria-hidden="true" />Text</a>
            </div>
            <div className="mt-3 space-y-2">
                {notes.map(([label, text]) => <div key={label} className="rounded-md bg-fill px-3 py-2.5"><p className="admin-meta">{label}</p><p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p></div>)}
                {changes}
            </div>
            <dl className="mt-1 divide-y divide-line">{rows.map(([label, value]) => value && <div key={label} className="flex justify-between gap-4 py-2.5"><dt className="shrink-0 text-soft">{label}</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{value}</dd></div>)}</dl>
            <SheetFold title="Customer"><AdminDetails items={contact} /></SheetFold>
            <SheetFold title="Assigned employee">{employee}</SheetFold>
            <SheetFold title="Customer agreement"><p className="mb-3 text-soft">A PDF of the policies the customer accepted.</p>{agreementButton}{agreementProblem}</SheetFold>
            <SheetFold title="History"><p className="admin-meta mb-3">Appointment {appointment.id}</p>{history}</SheetFold>
        </AdminDialog>;
    }

    const payment = appointment.paymentStatus ? paymentStatus(appointment.paymentStatus) : null;
    const depositAmount = appointment.depositAmount ? formatCents(Number(appointment.depositAmount)).replace(/\.00$/, "") : "";
    const holdEnds = appointment.paymentStatus === "AUTHORIZED" && parseServerTime(appointment.paymentAuthorizationExpiresAt);
    // "Deposit on hold" becomes "$50 deposit on hold until Sun, Jan 3, 8:00 AM".
    const deposit = (depositAmount && (!payment || payment.label.startsWith("Deposit ")) ? `${depositAmount} deposit${payment ? payment.label.slice(7) : ""}` : payment?.label ?? "")
        + (holdEnds ? ` until ${holdEnds.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" })}` : "");
    const options = [appointment.selectedSize, appointment.selectedLength, foundationOf(appointment), appointment.selectedTexture].filter(Boolean).join(" · ");
    // The Approve button already says an appointment is ready for approval.
    const shownStatuses = statuses.filter(({ label }) => label !== statusLabel("READY_FOR_APPROVAL"));

    return <AdminDialog drawer size="md" title={`${customer.firstName} ${customer.lastName}`} onClose={onClose} footer={(onApprove || onDeny) && <>
        {onDeny && <AdminButton variant="danger" onClick={onDeny}>Deny</AdminButton>}
        {onApprove && <AdminButton variant="primary" onClick={onApprove}>Approve</AdminButton>}
    </>}>
        {shownStatuses.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5">{shownStatuses.map(({ label, tone }) => <AdminBadge key={label} tone={tone}>{label}</AdminBadge>)}</div>}
        <div className="mb-2 flex gap-2 *:flex-1">
            <a href={`tel:${customer.phoneNumber}`} className={adminUi.secondaryButton}><Phone aria-hidden="true" />Call</a>
            <a href={textLink(appointment)} className={adminUi.secondaryButton}><MessageSquare aria-hidden="true" />Text</a>
            <a href={`mailto:${customer.email}`} className={adminUi.secondaryButton}><Mail aria-hidden="true" />Email</a>
        </div>
        <div className="space-y-2 empty:hidden">{changes}</div>

        <DetailLine icon={<Calendar className="text-soft" aria-hidden="true" />}>
            <p className="font-medium">{dayLabel(dayOf(appointment), today)} at {formatSalonTime(appointment.appointmentDateTime)}</p>
            {appointment.appointmentEndDateTime && <p className="text-soft">Ends at {formatSalonTime(appointment.appointmentEndDateTime)}</p>}
        </DetailLine>
        <DetailLine icon={<Scissors className="text-soft" aria-hidden="true" />}>
            <p className="font-medium">{serviceOf(appointment)}</p>
            {options && <p className="text-soft">{options}</p>}
        </DetailLine>
        <DetailLine icon={<DollarSign className="text-soft" aria-hidden="true" />}>
            <p className="font-medium">{servicePrice(appointment.price)?.replace(/\.00$/, "") ?? "No price"}</p>
            {deposit && <p className="text-soft">{deposit}</p>}
            {waitingNote}
        </DetailLine>
        {notes.map(([label, text]) => <DetailLine key={label} className="text-[var(--admin-note)]" icon={<MessageSquare aria-hidden="true" />}>
            <p className={cn("whitespace-pre-wrap", text && text.length > 160 ? "font-normal" : "font-medium")}><span className={cn(label === "Salon note" ? "font-normal" : "sr-only")}>{label}: </span>{text}{label === "Customer’s note" && <ReplyLink appointment={appointment} className="-my-1.5 ml-2.5 text-sm font-normal" />}</p>
        </DetailLine>)}

        <div className="mt-2 border-b border-line">
            <SheetFold title="Contact" value={customer.phoneNumber}><AdminDetails items={contact.slice(0, 2)} /></SheetFold>
            <SheetFold title="Employee" value={appointment.assignedStaffName || (appointment.assignedStaffId ? "Assigned" : "No one")}>{employee}</SheetFold>
            <SheetFold title="Customer agreement" value="PDF"><p className="mb-3 text-soft">A PDF of the policies the customer accepted.</p>{agreementButton}{agreementProblem}</SheetFold>
            <SheetFold title="History" value={eventsLoading || eventsError ? undefined : plural(events.length, "event")}>{history}</SheetFold>
        </div>
        <p className="admin-meta mt-3">Requested {formatServerTime(appointment.createdAt)} · {contact.slice(2).map(([label, value]) => <span key={label}>{label}: {value} · </span>)}Appointment {appointment.id}</p>
    </AdminDialog>;
}

export default memo(AppointmentManagement);
