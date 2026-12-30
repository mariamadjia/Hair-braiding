"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { Calendar, Clock, DollarSign, Phone } from "lucide-react";
import { AdminDialog, AdminEmptyState, AdminLine, AdminLoadError, AdminLoading, AdminPagination, StatusBadge } from "@/components/admin/AdminUI";
import { formatMoney, formatSalonTime, paymentStatus, plural, salonToday, smsLink } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { dayLabel } from "./AppointmentPhone";

interface Appointment {
    id: number; serviceName: string; selectedSize: string | null; selectedLength: string | null; appointmentDateTime: string; appointmentEndDateTime: string | null;
    durationMinutes: number | null; status: string; paymentStatus: string | null; amountPaid: number; paymentOutcome: string;
    cancelledByCustomer: boolean | null; cancellationReason: string | null;
}
interface CustomerDetail {
    id: number; firstName: string; lastName: string; email: string; phoneNumber: string;
    firstAppointmentDate: string | null; lastAppointmentDate: string | null; nextAppointmentDate: string | null;
    totalAppointments: number; completedVisits: number; upcomingAppointments: number;
    totalSpent: number; averageAppointmentValue: number; appointments: Appointment[];
    appointmentPage: number; appointmentTotalPages: number; appointmentTotalElements: number; notes: string | null;
}

/** "$50", and cents only when there are some. */
const money = (amount: number) => formatMoney(amount).replace(/\.00$/, "");

/** One customer, in a panel beside the list. On phones it opens from the bottom. */
function CustomerDetails({ customerId, onClose }: { customerId: number; onClose: () => void }) {
    const phone = usePhone();
    const [customer, setCustomer] = useState<CustomerDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [status, setStatus] = useState("ALL");

    const fetchDetails = useCallback(async (signal?: AbortSignal) => {
        setLoading(true); setError(null);
        try {
            const params = new URLSearchParams({ appointmentPage: String(page), appointmentSize: "10", appointmentStatus: status });
            const response = await fetch(`${API_BASE_URL}/api/customers/${customerId}?${params}`, { credentials: "include", cache: "no-store", signal });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) throw new Error("Your session has expired. Sign in again.");
                throw new Error(body.error || (response.status === 404 ? "This customer could not be found." : "This customer could not be loaded. Try again."));
            }
            setCustomer(body);
        } catch (err) { if (!(err instanceof DOMException && err.name === "AbortError")) setError(err instanceof Error ? err.message : "This customer could not be loaded. Try again."); }
        finally { if (!signal?.aborted) setLoading(false); }
    }, [customerId, page, status]);

    useEffect(() => { const controller = new AbortController(); void fetchDetails(controller.signal); return () => controller.abort(); }, [fetchDetails]);

    const paymentLabel = (appointment: Appointment) => {
        switch (appointment.paymentOutcome) {
            case "DEPOSIT_RETAINED": return `${money(appointment.amountPaid)} deposit kept`;
            case "AUTHORIZATION_RELEASED": return "Hold released, nothing charged";
            case "RELEASE_FAILED": return "Deposit hold could not be released";
            case "DEPOSIT_CAPTURED": return `${money(appointment.amountPaid)} deposit paid`;
            case "AUTHORIZED_NOT_CHARGED": return "Deposit on hold, not charged yet";
            default: return appointment.paymentStatus ? paymentStatus(appointment.paymentStatus).label : "No deposit recorded";
        }
    };
    const today = salonToday();
    const day = (value: string) => dayLabel(value.slice(0, 10), today);
    const when = (value: string) => `${day(value)} at ${formatSalonTime(value)}`;

    if (!customer) return <AdminDialog drawer={!phone} size="md" title="Customer" onClose={onClose}>{loading ? <AdminLoading label="Loading customer…" /> : <AdminLoadError onRetry={() => void fetchDetails()}>{error}</AdminLoadError>}</AdminDialog>;

    return <AdminDialog drawer={!phone} size="md" title={`${customer.firstName} ${customer.lastName}`} onClose={onClose}>
        {error && <div className="mb-3"><AdminLoadError onRetry={() => void fetchDetails()}>These details may be out of date. {error}</AdminLoadError></div>}
        <AdminLine icon={<Calendar className="text-soft" aria-hidden="true" />}>
            {customer.nextAppointmentDate ? <p className="font-medium">Next: {when(customer.nextAppointmentDate)}</p> : <p className="text-soft">No upcoming appointment</p>}
            {customer.upcomingAppointments > 1 && <p className="text-soft">{customer.upcomingAppointments} upcoming appointments</p>}
        </AdminLine>
        <AdminLine icon={<Clock className="text-soft" aria-hidden="true" />}>
            <p className="font-medium">{customer.completedVisits ? plural(customer.completedVisits, "visit") : "No visits yet"}</p>
            <p className="text-soft">{customer.lastAppointmentDate && `Last visit: ${day(customer.lastAppointmentDate)} · `}{plural(customer.totalAppointments, "appointment")} in total</p>
        </AdminLine>
        <AdminLine icon={<DollarSign className="text-soft" aria-hidden="true" />}>
            <p className="font-medium">{customer.totalSpent ? `${money(customer.totalSpent)} in deposits` : "No deposits paid"}</p>
            {customer.totalSpent > 0 && <p className="text-soft">{money(customer.averageAppointmentValue)} on average</p>}
        </AdminLine>
        <AdminLine icon={<Phone className="text-soft" aria-hidden="true" />}>
            {customer.phoneNumber ? <p className="font-medium">
                <a href={`tel:${customer.phoneNumber}`} className="inline-block hover:underline max-sm:-my-3 max-sm:py-3">{customer.phoneNumber}</a>
                <a href={smsLink(customer.phoneNumber)} aria-label={`Text ${customer.firstName} ${customer.lastName}`} className="admin-text-action -my-1.5 ml-2.5 text-sm font-normal max-sm:-my-3">Text</a>
            </p> : <p className="font-medium">No phone number</p>}
            {customer.email && <p className="text-soft"><a href={`mailto:${customer.email}`} className="inline-block hover:underline max-sm:-mb-3 max-sm:pb-3 max-sm:pt-1.5">{customer.email}</a></p>}
        </AdminLine>

        <section className="mt-2 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="admin-subtitle">Appointments <span className="font-normal text-soft">{customer.appointmentTotalElements}</span></h3>
                <select aria-label="Show appointments" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }} className="admin-input !w-auto"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="COMPLETED">Completed</option><option value="NO_SHOW">No-show</option><option value="DENIED">Denied</option><option value="CANCELLED">Cancelled</option></select>
            </div>
            {customer.appointments.length === 0 ? loading ? <AdminLoading label="Loading appointments…" /> : status === "ALL" ? <AdminEmptyState title="No appointments yet" /> : <AdminEmptyState title="No appointments with this status" description="Choose another status to see more." /> : <ul aria-busy={loading} className={cn("divide-y divide-line transition-opacity", loading && "opacity-60")}>{customer.appointments.map(appointment => <li key={appointment.id} className="py-3">
                <div className="flex items-start justify-between gap-3"><h4 className="min-w-0 font-medium [overflow-wrap:anywhere]">{appointment.serviceName}</h4><StatusBadge status={appointment.status} /></div>
                <p className="text-soft">{[when(appointment.appointmentDateTime), appointment.selectedSize, appointment.selectedLength].filter(Boolean).join(" · ")}</p>
                <p className="text-soft">{paymentLabel(appointment)}</p>
                {(appointment.cancelledByCustomer || appointment.cancellationReason) && <p className="text-soft">{[appointment.cancelledByCustomer && "Cancelled by the customer", appointment.cancellationReason && `Reason: ${appointment.cancellationReason}`].filter(Boolean).join(" · ")}</p>}
                <p className="admin-meta">Appointment {appointment.id}</p>
            </li>)}</ul>}
            {customer.appointmentTotalPages > 1 && <AdminPagination className="border-t border-line pt-3" label="Appointment history pages" page={page} totalPages={customer.appointmentTotalPages} disabled={loading} onChange={setPage} />}
        </section>
        <p className="admin-meta mt-3">Customer {customer.id}</p>
    </AdminDialog>;
}

export default memo(CustomerDetails);
