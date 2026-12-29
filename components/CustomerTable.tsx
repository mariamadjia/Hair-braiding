"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { AdminButton, AdminCard, AdminDetails, AdminEmptyState, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminPagination, AdminRefresh, AdminSearch } from "@/components/admin/AdminUI";
import { formatMoney, formatSalonDate, plural, updatedAt } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";

interface Customer {
    id: number; firstName: string; lastName: string; email: string; phoneNumber: string;
    lastAppointmentDate: string | null; nextAppointmentDate: string | null;
    totalAppointments: number; completedVisits: number; totalSpent: number;
}

export type CustomerListState = {
    query: string;
    segment: "ALL" | "UPCOMING" | "COMPLETED" | "CANCELLED" | "NO_UPCOMING";
    sort: "NAME_ASC" | "NAME_DESC" | "LAST_VISIT" | "NEXT_APPOINTMENT" | "VALUE" | "APPOINTMENTS";
    page: number;
};

interface Props {
    onViewDetails: (customerId: number) => void;
    state: CustomerListState;
    onStateChange: (state: CustomerListState) => void;
}

function CustomerTable({ onViewDetails, state, onStateChange }: Props) {
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const setState = (patch: Partial<CustomerListState>) => onStateChange({ ...state, ...patch });

    const fetchCustomers = useCallback(async (signal?: AbortSignal) => {
        setLoading(true); setError(null);
        try {
            const params = new URLSearchParams({ page: String(state.page), size: "20", query: state.query.trim(), segment: state.segment, sort: state.sort });
            const response = await fetch(`${API_BASE_URL}/api/customers?${params}`, { credentials: "include", cache: "no-store", signal });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) throw new Error("Your session has expired. Sign in again.");
                throw new Error(body.error || "Customers could not be loaded. Try again.");
            }
            setCustomers(body.content ?? []); setTotalPages(body.totalPages ?? 0); setTotalElements(body.totalElements ?? 0); setLastUpdated(new Date());
        } catch (err) { if (!(err instanceof DOMException && err.name === "AbortError")) setError(err instanceof Error ? err.message : "Customers could not be loaded. Try again."); }
        finally { if (!signal?.aborted) setLoading(false); }
    }, [state.page, state.query, state.segment, state.sort]);

    useEffect(() => { const controller = new AbortController(); const timer = window.setTimeout(() => void fetchCustomers(controller.signal), state.query ? 300 : 0); return () => { window.clearTimeout(timer); controller.abort(); }; }, [fetchCustomers, state.query]);

    const contact = (customer: Customer) => <>
        <a href={`mailto:${customer.email}`} className="block truncate hover:underline">{customer.email}</a>
        <a href={`tel:${customer.phoneNumber}`} className="block text-soft hover:underline">{customer.phoneNumber}</a>
    </>;

    return <AdminPage>
        <AdminPageHeader title="Customers" description="Find a customer and see their appointments and deposits." meta={updatedAt(lastUpdated)} actions={<AdminRefresh loading={loading} onClick={() => void fetchCustomers()} />} />

        <div className="admin-toolbar">
            <AdminSearch label="Search by name, email or phone" value={state.query} onChange={event => setState({ query: event.target.value, page: 0 })} />
            <select aria-label="Show customers" value={state.segment} onChange={event => setState({ segment: event.target.value as CustomerListState["segment"], page: 0 })} className="admin-input"><option value="ALL">All customers</option><option value="UPCOMING">Has an upcoming visit</option><option value="COMPLETED">Has completed a visit</option><option value="CANCELLED">Cancelled or denied</option><option value="NO_UPCOMING">No upcoming visit</option></select>
            <select aria-label="Sort customers" value={state.sort} onChange={event => setState({ sort: event.target.value as CustomerListState["sort"], page: 0 })} className="admin-input"><option value="NAME_ASC">Name, A to Z</option><option value="NAME_DESC">Name, Z to A</option><option value="NEXT_APPOINTMENT">Next appointment</option><option value="LAST_VISIT">Most recent visit</option><option value="VALUE">Most deposits paid</option><option value="APPOINTMENTS">Most appointments</option></select>
        </div>

        {error && <AdminLoadError onRetry={() => void fetchCustomers()}>{error}</AdminLoadError>}
        {!error && <AdminCard className="overflow-hidden" aria-busy={loading}>
            {loading && customers.length === 0 ? <AdminLoading label="Loading customers…" /> : customers.length === 0 ? <AdminEmptyState icon={<Users />} title="No customers found" description="Try a different search or filter." /> : <div className={loading ? "opacity-60" : ""}>
                <ul className="divide-y divide-line xl:hidden">{customers.map(customer => <li key={customer.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0"><h2 className="font-medium">{customer.firstName} {customer.lastName}</h2>{contact(customer)}</div>
                        <AdminButton size="sm" onClick={() => onViewDetails(customer.id)}>View</AdminButton>
                    </div>
                    <AdminDetails className="mt-3 gap-y-2" items={[["Next appointment", formatSalonDate(customer.nextAppointmentDate)], ["Last visit", formatSalonDate(customer.lastAppointmentDate)], ["Completed visits", `${customer.completedVisits} of ${customer.totalAppointments}`], ["Deposits paid", formatMoney(customer.totalSpent)]]} />
                </li>)}</ul>
                <div className="admin-table-wrap max-xl:hidden"><table className="admin-table">
                    <thead><tr><th scope="col">Customer</th><th scope="col">Contact</th><th scope="col">Next appointment</th><th scope="col">Last visit</th><th scope="col" className="admin-num">Appointments</th><th scope="col" className="admin-num">Completed</th><th scope="col" className="admin-num">Deposits paid</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{customers.map(customer => <tr key={customer.id}>
                        <td className="font-medium">{customer.firstName} {customer.lastName}</td>
                        <td className="max-w-60">{contact(customer)}</td>
                        <td className="whitespace-nowrap">{formatSalonDate(customer.nextAppointmentDate)}</td>
                        <td className="whitespace-nowrap">{formatSalonDate(customer.lastAppointmentDate)}</td>
                        <td className="admin-num">{customer.totalAppointments}</td>
                        <td className="admin-num">{customer.completedVisits}</td>
                        <td className="admin-num">{formatMoney(customer.totalSpent)}</td>
                        <td className="text-right"><AdminButton size="sm" aria-label={`View ${customer.firstName} ${customer.lastName}`} onClick={() => onViewDetails(customer.id)}>View</AdminButton></td>
                    </tr>)}</tbody>
                </table></div>
            </div>}
        </AdminCard>}

        {!error && customers.length > 0 && <AdminPagination label="Customer pages" page={state.page} totalPages={totalPages} summary={plural(totalElements, "customer")} disabled={loading} onChange={page => setState({ page })} />}
    </AdminPage>;
}

export default memo(CustomerTable);
