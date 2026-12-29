"use client";


import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Bell, Calendar, Inbox, MailWarning, X, XCircle } from "lucide-react";
import { AdminButton, AdminEmptyState, AdminIconButton, AdminLoadError, AdminLoading, AdminSegmented } from "@/components/admin/AdminUI";
import { formatCents, formatSalonDateTime } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import { parseSalonTime, parseServerTime } from "@/lib/server-time";

type Appointment = {
    id: number;
    customer?: { firstName?: string; lastName?: string };
    styleName?: string;
    selectedService?: string;
    service?: { name?: string };
    appointmentDateTime: string;
    status: string;
    createdAt?: string;
    updatedAt?: string;
    paymentStatus?: string;
    depositAmount?: number;
    paymentAuthorizationExpiresAt?: string;
    notificationStatus?: string;
    cancelledByCustomer?: boolean;
    customerCancellationReason?: string;
    lastSelfServiceChangeAt?: string;
    rescheduledFromDateTime?: string;
};

type Notice = {
    id: string;
    title: string;
    description: string;
    timestamp: string;
    actionLabel: string;
    icon: typeof Bell;
    tone: "neutral" | "success" | "warning" | "danger";
    destination?: "bookings" | "inbox";
};

type InboxItem = { read?: boolean; createdAt?: string };

const READ_KEY = "admin_notification_read_ids";
const DISMISSED_KEY = "admin_notification_dismissed_ids";

const loadIds = (key: string) => {
    try {
        const stored = JSON.parse(localStorage.getItem(key) || "[]");
        return new Set<string>(Array.isArray(stored) ? stored : []);
    } catch {
        return new Set<string>();
    }
};

const saveIds = (key: string, values: Set<string>) => {
    localStorage.setItem(key, JSON.stringify(Array.from(values).slice(-500)));
};

const person = (appointment: Appointment) =>
    [appointment.customer?.firstName, appointment.customer?.lastName].filter(Boolean).join(" ") || "A customer";

const style = (appointment: Appointment) =>
    appointment.styleName || appointment.selectedService || appointment.service?.name || "a service";

const money = (cents?: number) => formatCents(cents ?? 0);

const relativeTime = (value: string) => {
    const milliseconds = Date.now() - new Date(value).getTime();
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return "Just now";
    const minutes = Math.floor(milliseconds / 60_000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return days < 7 ? `${days}d ago` : new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const noticeTone = {
    neutral: "text-soft",
    success: "text-success",
    warning: "text-warning",
    danger: "text-error",
} as const;

export function noticesFromAppointments(appointments: Appointment[]): Notice[] {
    const notices: Notice[] = [];
    const now = Date.now();
    const recordedAt = (value?: string) => parseServerTime(value)?.toISOString();

    appointments.forEach((appointment) => {
        const created = recordedAt(appointment.createdAt) || recordedAt(appointment.updatedAt) || new Date().toISOString();
        const updated = recordedAt(appointment.updatedAt) || created;
        const changed = parseSalonTime(appointment.lastSelfServiceChangeAt)?.toISOString();
        const appointmentLabel = formatSalonDateTime(appointment.appointmentDateTime);

        const authorizedRequest = appointment.status === "PENDING" && appointment.paymentStatus === "AUTHORIZED";
        const zeroDepositReservation = appointment.paymentStatus === "NOT_REQUIRED"
            && ["PENDING", "APPROVED"].includes(appointment.status);
        if (authorizedRequest || zeroDepositReservation) {
            const zeroDeposit = appointment.paymentStatus === "NOT_REQUIRED";
            notices.push({
                id: `request-${appointment.id}`,
                title: appointment.status === "APPROVED" ? "New approved appointment" : "New appointment request",
                description: zeroDeposit
                    ? `${person(appointment)} requested ${style(appointment)} on ${appointmentLabel}. No deposit is required.`
                    : `${person(appointment)} requested ${style(appointment)} on ${appointmentLabel}. A ${money(appointment.depositAmount)} deposit is on hold.`,
                timestamp: created,
                actionLabel: appointment.status === "APPROVED" ? "View appointment" : "Review request",
                icon: Calendar,
                tone: "success",
            });
        }

        const authorizationExpired = appointment.paymentAuthorizationExpiresAt
            && (parseServerTime(appointment.paymentAuthorizationExpiresAt)?.getTime() ?? now) < now
            && appointment.paymentStatus === "AUTHORIZED";
        if (["FAILED", "PAYMENT_FAILED", "EXPIRED"].includes(appointment.paymentStatus || "") || authorizationExpired) {
            notices.push({
                id: `payment-issue-${appointment.id}`,
                title: authorizationExpired ? "Deposit hold expired" : "Payment problem",
                description: `${person(appointment)}’s payment for ${style(appointment)} needs attention.`,
                timestamp: updated,
                actionLabel: "Review payment",
                icon: AlertCircle,
                tone: "warning",
            });
        }

        if (appointment.status === "CANCELLED" || appointment.status === "DENIED") {
            notices.push({
                id: `cancelled-${appointment.id}-${appointment.lastSelfServiceChangeAt || appointment.updatedAt || appointment.createdAt || appointment.appointmentDateTime}`,
                title: appointment.status === "DENIED" ? "Appointment request denied" : appointment.cancelledByCustomer ? "Cancelled by customer" : "Appointment cancelled",
                description: appointment.cancelledByCustomer
                    ? `${person(appointment)} cancelled ${style(appointment)}${appointment.customerCancellationReason ? `: ${appointment.customerCancellationReason}` : "."}`
                    : `${person(appointment)} · ${style(appointment)} · ${appointmentLabel}.`,
                timestamp: changed || updated,
                actionLabel: "View appointment",
                icon: XCircle,
                tone: "danger",
            });
        }

        if (appointment.rescheduledFromDateTime && !appointment.cancelledByCustomer && appointment.lastSelfServiceChangeAt) {
            const previousLabel = formatSalonDateTime(appointment.rescheduledFromDateTime);
            notices.push({
                id: `rescheduled-${appointment.id}-${appointment.lastSelfServiceChangeAt}`,
                title: "Rescheduled by customer",
                description: `${person(appointment)} moved ${style(appointment)} from ${previousLabel} to ${appointmentLabel}.`,
                timestamp: changed || updated,
                actionLabel: "View appointment",
                icon: Calendar,
                tone: "neutral",
            });
        }

        if (appointment.notificationStatus === "FAILED") {
            notices.push({
                id: `delivery-failed-${appointment.id}`,
                title: "Message not delivered",
                description: `The latest update could not be delivered to ${person(appointment)}.`,
                timestamp: updated,
                actionLabel: "Review appointment",
                icon: MailWarning,
                tone: "warning",
            });
        }
    });

    return notices.sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime());
}

export function NotificationBell({
    token,
    onNavigate,
    onInboxUnreadCountChange,
}: {
    token: string;
    onNavigate: (section: string) => void;
    onInboxUnreadCountChange?: (count: number) => void;
}) {
    const [open, setOpen] = useState(false);
    const [filter, setFilter] = useState<"all" | "unread">("all");
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [inboxItems, setInboxItems] = useState<InboxItem[]>([]);
    const [readIds, setReadIds] = useState<Set<string>>(new Set());
    const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setReadIds(loadIds(READ_KEY));
        setDismissedIds(loadIds(DISMISSED_KEY));
    }, []);

    const loadNotifications = useCallback(async (quiet = false) => {
        if (!quiet) setLoading(true);
        setError("");
        try {
            const headers = { Authorization: `Bearer ${token}` };
            const [response, chatsResponse, applicationsResponse, waitlistResponse] = await Promise.all([
                fetch("/api/appointments", { headers, cache: "no-store" }),
                fetch(`${API_BASE_URL}/api/chat/messages`, { headers, cache: "no-store" }),
                fetch(`${API_BASE_URL}/api/admin/braider-applications`, { headers, cache: "no-store" }),
                fetch(`${API_BASE_URL}/api/admin/class-waitlist`, { headers, cache: "no-store" }),
            ]);
            const body = await response.json().catch(() => null);
            if (!response.ok) throw new Error(body?.error || "Notifications could not be loaded.");
            setAppointments(Array.isArray(body) ? body : body?.content ?? []);
            const chats = chatsResponse.ok ? await chatsResponse.json().catch(() => []) : [];
            const applications = applicationsResponse.ok ? await applicationsResponse.json().catch(() => []) : [];
            const waitlist = waitlistResponse.ok ? await waitlistResponse.json().catch(() => []) : [];
            setInboxItems([
                ...(Array.isArray(chats) ? chats : []),
                ...(Array.isArray(applications) ? applications : []),
                ...(Array.isArray(waitlist) ? waitlist : []),
            ]);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Notifications could not be loaded.");
        } finally {
            if (!quiet) setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        void loadNotifications();
        const refresh = () => { if (document.visibilityState === "visible") void loadNotifications(true); };
        const interval = window.setInterval(refresh, 15_000);
        window.addEventListener("focus", refresh);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener("focus", refresh);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [loadNotifications]);

    useEffect(() => {
        if (!open) return;
        const handlePointer = (event: MouseEvent) => {
            if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", handlePointer);
        document.addEventListener("keydown", handleKey);
        return () => {
            document.removeEventListener("mousedown", handlePointer);
            document.removeEventListener("keydown", handleKey);
        };
    }, [open]);

    const notices = useMemo(
        () => noticesFromAppointments(appointments).filter((notice) => !dismissedIds.has(notice.id)),
        [appointments, dismissedIds],
    );
    const inboxUnreadCount = inboxItems.filter((item) => !item.read).length;
    const inboxNotice = useMemo<Notice | null>(() => {
        if (!inboxUnreadCount) return null;
        const newestTimestamp = inboxItems
            .filter((item) => !item.read && item.createdAt)
            .map((item) => parseServerTime(item.createdAt)?.toISOString() ?? new Date().toISOString())
            .sort((left, right) => new Date(right).getTime() - new Date(left).getTime())[0] ?? new Date().toISOString();
        return {
            id: "inbox-unread",
            title: inboxUnreadCount === 1 ? "New inbox message" : `${inboxUnreadCount} new inbox items`,
            description: inboxUnreadCount === 1
                ? "A website message, braider application or class sign-up is waiting for you."
                : "Website messages, braider applications or class sign-ups are waiting for you.",
            timestamp: newestTimestamp,
            actionLabel: "Open inbox",
            icon: Inbox,
            tone: "danger",
            destination: "inbox",
        };
    }, [inboxItems, inboxUnreadCount]);
    const appointmentUnreadCount = notices.filter((notice) => !readIds.has(notice.id)).length;
    const unreadCount = appointmentUnreadCount + inboxUnreadCount;
    const visible = [inboxNotice, ...notices]
        .filter((notice): notice is Notice => Boolean(notice))
        .filter((notice) => filter === "all" || notice.destination === "inbox" || !readIds.has(notice.id))
        .slice(0, 10);

    useEffect(() => {
        onInboxUnreadCountChange?.(inboxUnreadCount);
    }, [inboxUnreadCount, onInboxUnreadCountChange]);

    const updateRead = (next: Set<string>) => {
        setReadIds(next);
        saveIds(READ_KEY, next);
    };

    const openNotice = (notice: Notice) => {
        if (notice.destination === "inbox") {
            setOpen(false);
            onNavigate("inbox");
            return;
        }
        const next = new Set(readIds);
        next.add(notice.id);
        updateRead(next);
        setOpen(false);
        onNavigate("bookings");
    };

    const dismiss = (notice: Notice) => {
        const next = new Set(dismissedIds);
        next.add(notice.id);
        setDismissedIds(next);
        saveIds(DISMISSED_KEY, next);
    };

    const markAllRead = () => {
        const next = new Set(readIds);
        notices.forEach((notice) => next.add(notice.id));
        updateRead(next);
    };

    return (
        <div ref={containerRef} className="relative">
            <AdminIconButton label={`Notifications, ${unreadCount} unread`} ghost aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative">
                <Bell className="!size-5" />
                {unreadCount > 0 && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-error-solid px-1 text-center text-xs font-medium leading-4 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </AdminIconButton>

            {open && (
                <section role="dialog" aria-label="Notifications" className="admin-menu fixed inset-x-3 top-16 z-50 flex max-h-[calc(100dvh-5rem)] flex-col !p-0 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:max-h-[36rem] sm:w-96">
                    <header className="border-b border-line p-3 pl-4">
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="admin-section-title">Notifications</h2>
                            <AdminIconButton label="Close" ghost size="sm" onClick={() => setOpen(false)}><X /></AdminIconButton>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <AdminSegmented label="Show notifications" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }]} />
                            {appointmentUnreadCount > 0 && <AdminButton size="sm" variant="ghost" onClick={markAllRead}>Mark all as read</AdminButton>}
                        </div>
                    </header>

                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {loading ? <AdminLoading label="Loading notifications…" />
                            : error ? <div className="p-4"><AdminLoadError onRetry={() => void loadNotifications()}>{error}</AdminLoadError></div>
                            : visible.length === 0 ? <AdminEmptyState title={filter === "unread" ? "You’re all caught up" : "No notifications"} description="New requests, changes and payment problems will appear here." />
                            : <ul className="divide-y divide-line">
                                {visible.map((notice) => {
                                    const Icon = notice.icon;
                                    const unread = notice.destination === "inbox" || !readIds.has(notice.id);
                                    return (
                                        <li key={notice.id} className="flex items-start gap-1 pr-2 hover:bg-subtle">
                                            <button type="button" onClick={() => openNotice(notice)} className="flex min-w-0 flex-1 gap-3 py-3 pl-4 text-left">
                                                <Icon className={`mt-0.5 size-4 ${noticeTone[notice.tone]}`} aria-hidden="true" />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-center gap-2"><span className="font-medium">{notice.title}</span>{unread && <span className="size-2 shrink-0 rounded-full bg-info" role="img" aria-label="Unread" />}</span>
                                                    <span className="mt-0.5 block text-soft">{notice.description}</span>
                                                    <time dateTime={notice.timestamp} className="admin-meta mt-1 block">{relativeTime(notice.timestamp)}</time>
                                                </span>
                                            </button>
                                            {notice.destination !== "inbox" && <AdminIconButton label={`Dismiss ${notice.title.toLowerCase()}`} ghost size="sm" onClick={() => dismiss(notice)} className="mt-2"><X /></AdminIconButton>}
                                        </li>
                                    );
                                })}
                            </ul>}
                    </div>

                    <footer className="border-t border-line p-2"><AdminButton variant="ghost" className="w-full" onClick={() => { setOpen(false); onNavigate("bookings"); }}>All appointments</AdminButton></footer>
                </section>
            )}
        </div>
    );
}
