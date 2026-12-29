"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AdminAlert, AdminButton, AdminCard, AdminCardHeader, AdminDetails, AdminEmptyState, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminPagination, AdminRefresh, StatusBadge } from "@/components/admin/AdminUI";
import { formatMoney as money, formatSalonDate, formatSalonDateTime, plural } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";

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

function CustomerDetails({ customerId, onBack }: { customerId: number; onBack: () => void }) {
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
            case "DEPOSIT_RETAINED": return `Deposit kept: ${money(appointment.amountPaid)}`;
            case "AUTHORIZATION_RELEASED": return "Hold released, nothing charged";
            case "RELEASE_FAILED": return "Deposit hold could not be released";
            case "DEPOSIT_CAPTURED": return `Deposit paid: ${money(appointment.amountPaid)}`;
            case "AUTHORIZED_NOT_CHARGED": return "Deposit on hold, not charged yet";
            default: return `Paid: ${money(appointment.amountPaid)}`;
        }
    };
    const back = <AdminButton variant="ghost" size="sm" onClick={onBack} className="-ml-2.5"><ArrowLeft />All customers</AdminButton>;

    if (loading && !customer) return <AdminLoading label="Loading customer…" />;
    if (!customer) return <AdminPage>{back}{error && <AdminLoadError onRetry={() => void fetchDetails()}>{error}</AdminLoadError>}</AdminPage>;

    return <AdminPage>
        {back}
        <AdminPageHeader className="!mt-2" title={`${customer.firstName} ${customer.lastName}`} meta={`Customer ${customer.id}`} actions={<AdminRefresh loading={loading} onClick={() => void fetchDetails()} />} />
        {error && <AdminLoadError onRetry={() => void fetchDetails()}>These details may be out of date. {error}</AdminLoadError>}
        {customer.nextAppointmentDate && <AdminAlert>Next appointment: {formatSalonDateTime(customer.nextAppointmentDate)}</AdminAlert>}

        <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
            <AdminCard>
                <AdminCardHeader title="Contact" />
                <AdminDetails className="admin-card-body grid-cols-1" items={[
                    ["Email", <a key="email" href={`mailto:${customer.email}`} className="hover:underline">{customer.email}</a>],
                    ["Phone", <a key="phone" href={`tel:${customer.phoneNumber}`} className="hover:underline">{customer.phoneNumber}</a>],
                ]} />
            </AdminCard>
            <AdminCard>
                <AdminCardHeader title="Summary" />
                <AdminDetails className="admin-card-body md:grid-cols-3" items={[
                    ["Appointments", customer.totalAppointments],
                    ["Completed visits", customer.completedVisits],
                    ["Upcoming", customer.upcomingAppointments],
                    ["Deposits paid", money(customer.totalSpent)],
                    ["Average deposit", money(customer.averageAppointmentValue)],
                    ["Last visit", formatSalonDate(customer.lastAppointmentDate)],
                ]} />
            </AdminCard>
        </div>

        <AdminCard>
            <AdminCardHeader title="Appointment history" description={plural(customer.appointmentTotalElements, "appointment")} actions={
                <select aria-label="Show appointments" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }} className="admin-input"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="COMPLETED">Completed</option><option value="NO_SHOW">No-show</option><option value="DENIED">Denied</option><option value="CANCELLED">Cancelled</option></select>
            } />
            {loading ? <AdminLoading label="Loading appointments…" /> : customer.appointments.length === 0 ? <AdminEmptyState title="No appointments with this status" description="Choose another status to see more." /> : <ul className="divide-y divide-line">{customer.appointments.map(appointment => <li key={appointment.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 font-medium">{appointment.serviceName}<StatusBadge status={appointment.status} /></h3>
                    <p className="mt-0.5 text-soft">{formatSalonDateTime(appointment.appointmentDateTime)}</p>
                    {(appointment.selectedSize || appointment.selectedLength) && <p className="text-soft">{[appointment.selectedSize && `Size: ${appointment.selectedSize}`, appointment.selectedLength && `Length: ${appointment.selectedLength}`].filter(Boolean).join(" · ")}</p>}
                    <p className="admin-meta mt-0.5">Appointment {appointment.id}{appointment.cancelledByCustomer ? " · Cancelled by the customer" : ""}</p>
                    {appointment.cancellationReason && <p className="admin-meta mt-0.5">Reason: {appointment.cancellationReason}</p>}
                </div>
                <div className="shrink-0 sm:text-right"><p className="font-medium">{paymentLabel(appointment)}</p></div>
            </li>)}</ul>}
            {customer.appointmentTotalPages > 1 && <AdminPagination className="border-t border-line px-4 py-3 sm:px-5" label="Appointment history pages" page={page} totalPages={customer.appointmentTotalPages} disabled={loading} onChange={setPage} />}
        </AdminCard>
    </AdminPage>;
}

export default memo(CustomerDetails);
