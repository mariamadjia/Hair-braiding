"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { ChevronRight, ListFilter, Users } from "lucide-react";
import { AdminButton, AdminCard, AdminDialog, AdminEmptyState, AdminField, AdminIconButton, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminPagination, AdminRefresh, AdminSearch, adminUi } from "@/components/admin/AdminUI";
import { formatMoney, formatSalonTime, plural, salonToday, smsLink, updatedAt } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { dayLabel } from "./AppointmentPhone";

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

const SEGMENTS: Record<CustomerListState["segment"], string> = { ALL: "All customers", UPCOMING: "Has an upcoming visit", COMPLETED: "Has completed a visit", CANCELLED: "Cancelled or denied", NO_UPCOMING: "No upcoming visit" };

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
    const phone = usePhone();
    const [filtersOpen, setFiltersOpen] = useState(false);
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

    const today = salonToday();
    const day = (value: string) => dayLabel(value.slice(0, 10), today);
    const next = (customer: Customer) => customer.nextAppointmentDate && `${day(customer.nextAppointmentDate)} at ${formatSalonTime(customer.nextAppointmentDate)}`;
    const visits = (customer: Customer) => customer.completedVisits ? plural(customer.completedVisits, "visit") : "No visits yet";
    // The list shows the number it is sorted by, so the order makes sense.
    const sortedBy = (customer: Customer) => state.sort === "VALUE" ? `${formatMoney(customer.totalSpent)} in deposits` : state.sort === "APPOINTMENTS" ? plural(customer.totalAppointments, "appointment") : null;
    const filtered = state.segment !== "ALL" || state.sort !== "NAME_ASC";

    const search = <AdminSearch label="Search by name, email or phone" value={state.query} onChange={event => setState({ query: event.target.value, page: 0 })} className={cn(phone && "min-w-0 flex-1")} />;
    const segmentSelect = <select aria-label="Show customers" value={state.segment} onChange={event => setState({ segment: event.target.value as CustomerListState["segment"], page: 0 })} className="admin-input">{Object.entries(SEGMENTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>;
    const sortSelect = <select aria-label="Sort customers" value={state.sort} onChange={event => setState({ sort: event.target.value as CustomerListState["sort"], page: 0 })} className="admin-input"><option value="NAME_ASC">Name, A to Z</option><option value="NAME_DESC">Name, Z to A</option><option value="NEXT_APPOINTMENT">Next appointment</option><option value="LAST_VISIT">Most recent visit</option><option value="VALUE">Most deposits paid</option><option value="APPOINTMENTS">Most appointments</option></select>;

    const row = (customer: Customer) => {
        const name = `${customer.firstName} ${customer.lastName}`;
        return <li key={customer.id} className="@container">
            <div className="grid grid-cols-2 items-center gap-x-5 gap-y-2 px-5 py-[0.8125rem] @min-[52rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                <div className="min-w-0">
                    <h2 className="text-base font-semibold leading-[1.375rem] [overflow-wrap:anywhere]">{name}</h2>
                    <a href={`tel:${customer.phoneNumber}`} className="block w-fit whitespace-nowrap text-soft hover:underline">{customer.phoneNumber}</a>
                </div>
                <div className="min-w-0">{next(customer) ? <><p className="font-medium">{next(customer)}</p><p className="text-soft">Next appointment</p></> : <p className="text-soft">Nothing booked</p>}</div>
                <div className="min-w-0">
                    <p className={customer.completedVisits ? "font-medium" : "text-soft"}>{visits(customer)}</p>
                    {(sortedBy(customer) || customer.lastAppointmentDate) && <p className="text-soft">{sortedBy(customer) ?? `Last visit: ${day(customer.lastAppointmentDate!)}`}</p>}
                </div>
                <div className="flex justify-end gap-2">
                    {customer.phoneNumber && <a href={smsLink(customer.phoneNumber)} aria-label={`Text ${name}`} className={adminUi.secondaryButton}>Text</a>}
                    <AdminButton aria-label={`Details for ${name}`} onClick={() => onViewDetails(customer.id)}>Details</AdminButton>
                </div>
            </div>
        </li>;
    };
    const card = (customer: Customer) => <article key={customer.id} className="admin-card admin-tap-card">
        <button type="button" onClick={() => onViewDetails(customer.id)} className="admin-tap-card-open">
            <span className="flex items-center justify-between gap-3 text-base font-semibold"><span className="min-w-0 truncate">{customer.firstName} {customer.lastName}</span><ChevronRight className="size-[1.125rem] shrink-0 text-faint" aria-hidden="true" /></span>
            <span className="block text-soft">{[visits(customer), sortedBy(customer)].filter(Boolean).join(" · ")}</span>
            {next(customer) ? <span className="block font-medium">Next: {next(customer)}</span> : <span className="block text-soft">Nothing booked</span>}
        </button>
    </article>;

    return <AdminPage className={cn(phone && "admin-page-phone")}>
        {phone ? <div>
            <h1 className="sr-only">Customers</h1>
            <div className="flex items-center gap-1">{search}<AdminIconButton label={filtered ? "Filter and sort, in use" : "Filter and sort"} ghost onClick={() => setFiltersOpen(true)} className="relative -mr-2"><ListFilter />{filtered && <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-full bg-strong" />}</AdminIconButton></div>
            {state.segment !== "ALL" && <p className="mt-1 flex items-center justify-between gap-3 text-soft"><span>Only showing: {SEGMENTS[state.segment]}</span><button type="button" className="admin-text-action shrink-0" onClick={() => setState({ segment: "ALL", page: 0 })}>Show all</button></p>}
        </div> : <>
            <AdminPageHeader title="Customers" meta={updatedAt(lastUpdated)} actions={<AdminRefresh loading={loading} onClick={() => void fetchCustomers()} />} />
            <div className="admin-toolbar">{search}{segmentSelect}{sortSelect}</div>
        </>}

        {error ? <AdminLoadError onRetry={() => void fetchCustomers()}>{error}</AdminLoadError>
            : customers.length === 0 ? <AdminCard aria-busy={loading}>{loading ? <AdminLoading label="Loading customers…" /> : <AdminEmptyState icon={<Users />} title="No customers found" description="Try a different search or filter." />}</AdminCard>
            : <div aria-busy={loading} className={cn("transition-opacity", loading && "opacity-60")}>{phone ? <div className="space-y-2">{customers.map(card)}</div> : <AdminCard className="overflow-hidden"><ul className="divide-y divide-line">{customers.map(row)}</ul></AdminCard>}</div>}

        {!error && customers.length > 0 && <AdminPagination label="Customer pages" page={state.page} totalPages={totalPages} summary={plural(totalElements, "customer")} disabled={loading} onChange={page => setState({ page })} />}
        {phone && <p className="admin-meta flex items-center justify-center gap-1.5">{lastUpdated && <>{updatedAt(lastUpdated)} · </>}<button type="button" className="admin-text-action" disabled={loading} onClick={() => void fetchCustomers()}>Refresh</button></p>}

        {phone && filtersOpen && <AdminDialog size="sm" title="Filter and sort" onClose={() => setFiltersOpen(false)} bodyClassName="space-y-4" footer={<div className="flex gap-2 *:flex-1">
            <AdminButton disabled={!filtered} onClick={() => setState({ segment: "ALL", sort: "NAME_ASC", page: 0 })}>Reset</AdminButton>
            <AdminButton variant="primary" onClick={() => setFiltersOpen(false)}>Show</AdminButton>
        </div>}>
            <AdminField label="Show">{segmentSelect}</AdminField>
            <AdminField label="Sort by">{sortSelect}</AdminField>
        </AdminDialog>}
    </AdminPage>;
}

export default memo(CustomerTable);
