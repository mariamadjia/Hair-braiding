"use client";

import { useState, useEffect } from "react";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminIconButton, AdminLoadError, AdminLoading, AdminSwitch, RequiredNote, confirmAction, notify } from "@/components/admin/AdminUI";
import { formatSalonDateTime as formatDateTime, humanize } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";

type BlockedSlot = {
    id: number;
    startDateTime: string;
    endDateTime: string;
    reason: string;
    isRecurring: boolean;
    recurrencePattern?: string;
    recurrenceEndDate?: string;
    createdByName?: string;
    createdAt: string;
};

type BookedClient = { appointmentId: number; customerName: string; startDateTime: string };

const SALON_TIME_ZONE = 'America/Chicago';

const salonDate = (date: Date) => new Intl.DateTimeFormat('en-CA', {
    timeZone: SALON_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit'
}).format(date);

export default function BlockTimeModal() {
    const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    // Clients already booked during the time being blocked; "unknown" when that could not be checked.
    const [booked, setBooked] = useState<BookedClient[] | "unknown" | null>(null);
    
    // Form state
    const [startDate, setStartDate] = useState('');
    const [startTime, setStartTime] = useState('09:00');
    const [endDate, setEndDate] = useState('');
    const [endTime, setEndTime] = useState('17:00');
    const [reason, setReason] = useState('');
    const [isRecurring, setIsRecurring] = useState(false);
    const [recurrencePattern, setRecurrencePattern] = useState('');

    // Once only: reloading while someone is typing would replace the form with a spinner.
    useEffect(() => {
        void fetchBlockedSlots();
    }, []);

    // A warning only describes the times it was checked for.
    useEffect(() => {
        setBooked(null);
        setFormError(null);
    }, [showForm, startDate, startTime, endDate, endTime, isRecurring, recurrencePattern]);

    const fetchBlockedSlots = async () => {
        setLoading(true);
        setError(null);
        try {
            const now = new Date();
            const futureDate = new Date();
            futureDate.setMonth(futureDate.getMonth() + 3);
            const startRange = `${salonDate(now)}T00:00:00`;
            const endRange = `${salonDate(futureDate)}T23:59:59`;

            const response = await fetch(
                `${API_BASE_URL}/api/availability/blocked-times?startDate=${encodeURIComponent(startRange)}&endDate=${encodeURIComponent(endRange)}`,
                {
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            if (!response.ok) throw new Error('Blocked dates could not be loaded.');

            const data = await response.json();
            setBlockedSlots(data);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Blocked dates could not be loaded.');
        } finally {
            setLoading(false);
        }
    };

    const createBlockedSlot = async (blockAnyway = false) => {
        if (saving) return;
        const problem = !startDate || !endDate || !startTime || !endTime || !reason.trim()
            ? 'Fill in the dates, times and reason.'
            : startDate > endDate
                ? 'The end date must be on or after the start date.'
                : (startDate === endDate || isRecurring) && startTime >= endTime
                    ? 'The end time must be after the start time.'
                    : isRecurring && !recurrencePattern
                        ? 'Choose how often this repeats.'
                        : null;
        setFormError(problem);
        if (problem) {
            return;
        }

        const body = JSON.stringify({
            startDateTime: `${startDate}T${startTime}:00`,
            endDateTime: `${isRecurring ? startDate : endDate}T${endTime}:00`,
            reason: reason.trim(),
            isRecurring,
            recurrencePattern: isRecurring ? recurrencePattern : null,
            recurrenceEndDate: isRecurring ? endDate : null,
        });
        const post = (path: string) => fetch(`${API_BASE_URL}${path}`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body,
        });

        setSaving(true);

        try {
            if (!blockAnyway) {
                const found: BookedClient[] | "unknown" = await post('/api/availability/block-time/check')
                    .then(async check => check.ok ? await check.json() : "unknown" as const)
                    .catch(() => "unknown" as const);
                if (found === "unknown" || found.length) {
                    setBooked(found);
                    return;
                }
            }

            const response = await post('/api/availability/block-time');

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error || 'This time could not be blocked. Try again.';
                
                // Provide specific error messages
                if (errorMessage.includes('overlap')) {
                    throw new Error('This overlaps a time you already blocked. Choose a different time.');
                } else if (errorMessage.includes('invalid')) {
                    throw new Error('Check the dates and times.');
                } else {
                    throw new Error(errorMessage);
                }
            }

            // Reset form
            setStartDate('');
            setStartTime('09:00');
            setEndDate('');
            setEndTime('17:00');
            setReason('');
            setIsRecurring(false);
            setRecurrencePattern('');
            setShowForm(false);

            // Refresh list
            fetchBlockedSlots();
            notify('Time blocked.');
        } catch (error) {
            console.error('Error creating blocked slot:', error);
            const errorMessage = error instanceof Error ? error.message : 'This time could not be blocked. Try again.';
            setFormError(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    const deleteBlockedSlot = async (id: number) => {
        if (!(await confirmAction({ title: 'Remove this blocked time?', description: 'Customers will be able to book it again.', confirmLabel: 'Remove', danger: true }))) return;
        setError(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/availability/blocked-times/${id}`, {
                method: 'DELETE',
                credentials: 'include'
            });

            if (!response.ok) throw new Error('Failed to delete blocked slot');

            fetchBlockedSlots();
            notify('Blocked time removed.');
        } catch (error) {
            console.error('Error deleting blocked slot:', error);
            setError('This blocked time could not be removed. Try again.');
        }
    };

    const openForm = (start: string, end: string, days = 0, why = '', repeats = '') => {
        const last = new Date();
        last.setDate(last.getDate() + days);
        setStartDate(salonDate(new Date()));
        setStartTime(start);
        setEndDate(salonDate(last));
        setEndTime(end);
        setReason(why);
        setIsRecurring(Boolean(repeats));
        setRecurrencePattern(repeats);
        setShowForm(true);
    };

    return (
        <div className="space-y-5">
            {error && <AdminLoadError onRetry={() => void fetchBlockedSlots()}>{error}</AdminLoadError>}
            <AdminCard>
                <AdminCardHeader title="Blocked dates" description="Times when customers can’t book, for the next 3 months." actions={<>
                    <AdminButton onClick={() => openForm('00:00', '23:59', 0, 'Full day blocked')}>Full day</AdminButton>
                    <AdminButton onClick={() => openForm('00:00', '23:59', 7, 'Vacation')}>Vacation</AdminButton>
                    <AdminButton onClick={() => openForm('12:00', '13:00', 0, 'Lunch break', 'DAILY')}>Lunch break</AdminButton>
                    <AdminButton variant="primary" onClick={() => openForm('09:00', '17:00')}><Plus />Block time</AdminButton>
                </>} />
                {loading && !blockedSlots.length ? <AdminLoading label="Loading blocked dates…" /> : blockedSlots.length === 0 ? <AdminEmptyState icon={<CalendarOff />} title="No blocked dates" description="Customers can book any time you are open." /> : (
                    <ul className="divide-y divide-line">
                        {blockedSlots.map((slot) => (
                            <li key={slot.id} className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                                <div className="min-w-0">
                                    <p className="flex flex-wrap items-center gap-2 font-medium">{slot.reason}{slot.isRecurring && slot.recurrencePattern && <AdminBadge>Repeats {humanize(slot.recurrencePattern).toLowerCase()}</AdminBadge>}</p>
                                    <p className="text-soft">{formatDateTime(slot.startDateTime)} to {formatDateTime(slot.endDateTime)}</p>
                                    {slot.createdByName && <p className="admin-meta mt-0.5">Added by {slot.createdByName}</p>}
                                </div>
                                <AdminIconButton danger label={`Remove ${slot.reason}, ${formatDateTime(slot.startDateTime)}`} onClick={() => void deleteBlockedSlot(slot.id)}><Trash2 /></AdminIconButton>
                            </li>
                        ))}
                    </ul>
                )}
            </AdminCard>

            {showForm && (
                <AdminDialog title="Block time" description="San Antonio (Central) time." busy={saving} onClose={() => setShowForm(false)} bodyClassName="space-y-4" footer={booked ? <>
                    <AdminButton onClick={() => setBooked(null)} disabled={saving}>Go back</AdminButton>
                    <AdminButton variant="primary" onClick={() => void createBlockedSlot(true)} loading={saving}>Block anyway</AdminButton>
                </> : <>
                    <AdminButton onClick={() => setShowForm(false)} disabled={saving}>Cancel</AdminButton>
                    <AdminButton variant="primary" onClick={() => void createBlockedSlot()} loading={saving}>Block this time</AdminButton>
                </>}>
                    <div className="grid grid-cols-2 gap-4">
                        <AdminField label="Start date" required><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="admin-input" /></AdminField>
                        <AdminField label="Start time" required><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="admin-input" /></AdminField>
                        <AdminField label={isRecurring ? "Repeat until" : "End date"} required><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="admin-input" /></AdminField>
                        <AdminField label="End time" required><input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="admin-input" /></AdminField>
                    </div>
                    <AdminField label="Reason" required hint="For example, holiday or personal time."><input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="admin-input" /></AdminField>
                    <div className="flex items-center justify-between gap-4"><span className="font-medium">Repeat this block</span><AdminSwitch label="Repeat this block" checked={isRecurring} onChange={setIsRecurring} /></div>
                    {isRecurring && <AdminField label="How often" required>
                        <select value={recurrencePattern} onChange={(e) => setRecurrencePattern(e.target.value)} className="admin-input">
                            <option value="">Choose one</option>
                            <option value="DAILY">Daily</option>
                            <option value="WEEKLY">Weekly</option>
                            <option value="MONTHLY">Monthly</option>
                        </select>
                    </AdminField>}
                    <RequiredNote />
                    {formError && <AdminAlert tone="error">{formError}</AdminAlert>}
                    {booked && <div role="alert" className="admin-alert admin-alert-warning"><div>
                        <p className="font-medium">{booked === "unknown" ? "We couldn’t check if customers are booked then." : booked.length === 1 ? "A customer is already booked then" : `${booked.length} customers are already booked then`}</p>
                        {booked !== "unknown" && <ul className="mt-1.5 max-h-56 space-y-1 overflow-y-auto">
                            {booked.map(client => <li key={client.appointmentId} className="break-words"><span className="font-medium">{client.customerName}</span> · {formatDateTime(client.startDateTime)}</li>)}
                        </ul>}
                        <p className="mt-1.5">Blocking this time stops new bookings. It doesn’t cancel or move anyone.</p>
                    </div></div>}
                </AdminDialog>
            )}
        </div>
    );
}
