"use client";

import { useState, useEffect } from "react";
import { X, Calendar, Clock, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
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

    useEffect(() => {
        // Listen for save trigger from parent
        const handleTriggerSave = (e: CustomEvent) => {
            if (e.detail.tab === 'blocked' && showForm) {
                createBlockedSlot();
            }
        };

        window.addEventListener('triggerSave', handleTriggerSave as EventListener);

        return () => {
            window.removeEventListener('triggerSave', handleTriggerSave as EventListener);
        };
    }, [showForm, startDate, startTime, endDate, endTime, reason, isRecurring, recurrencePattern]);

    // A warning only describes the times it was checked for.
    useEffect(() => {
        setBooked(null);
        setFormError(null);
    }, [showForm, startDate, startTime, endDate, endTime, isRecurring, recurrencePattern]);

    const fetchBlockedSlots = async () => {
        setLoading(true);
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

            if (!response.ok) throw new Error('Failed to fetch blocked slots');

            const data = await response.json();
            setBlockedSlots(data);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Failed to load blocked dates');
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
            window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: problem, success: false } }));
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
        window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: true, error: null, success: false } }));

        try {
            if (!blockAnyway) {
                const found: BookedClient[] | "unknown" = await post('/api/availability/block-time/check')
                    .then(async check => check.ok ? await check.json() : "unknown" as const)
                    .catch(() => "unknown" as const);
                if (found === "unknown" || found.length) {
                    setBooked(found);
                    window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: null, success: false } }));
                    return;
                }
            }

            const response = await post('/api/availability/block-time');

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error || 'Failed to create blocked slot';
                
                // Provide specific error messages
                if (errorMessage.includes('overlap')) {
                    throw new Error('This time overlaps with an existing blocked date. Please choose a different time.');
                } else if (errorMessage.includes('invalid')) {
                    throw new Error('Invalid date or time format. Please check your inputs.');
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

            window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: null, success: true } }));
        } catch (error) {
            console.error('Error creating blocked slot:', error);
            const errorMessage = error instanceof Error ? error.message : 'Failed to block time slot';
            setFormError(errorMessage);
            window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: errorMessage, success: false } }));
        } finally {
            setSaving(false);
        }
    };

    const deleteBlockedSlot = async (id: number) => {
        if (!confirm('Remove this blocked time? Clients will be able to book it again.')) return;
        setError(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/availability/blocked-times/${id}`, {
                method: 'DELETE',
                credentials: 'include'
            });

            if (!response.ok) throw new Error('Failed to delete blocked slot');

            fetchBlockedSlots();
        } catch (error) {
            console.error('Error deleting blocked slot:', error);
            setError('This blocked time could not be removed. Please try again.');
        }
    };

    const formatDateTime = (dateTimeString: string) => {
        const [datePart, timePart = '00:00'] = dateTimeString.split('T');
        const [year, month, day] = datePart.split('-').map(Number);
        const [hour, minute] = timePart.split(':').map(Number);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
            .format(new Date(Date.UTC(year, month - 1, 1)));
        return `${monthLabel} ${day}, ${year}, ${hour12}:${String(minute).padStart(2, '0')} ${ampm} CT`;
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-neutral-400" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-lg font-medium text-neutral-900">Blocked Time Slots</h3>
                    <p className="text-sm text-neutral-600">Block specific dates and times when appointments cannot be booked</p>
                </div>
                <Button
                    onClick={() => setShowForm(!showForm)}
                    className="bg-neutral-900 hover:bg-neutral-800"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Blocked Date
                </Button>
            </div>

            {/* Quick Block Actions */}
            <div className="flex flex-col sm:flex-row gap-3">
                <button
                    onClick={() => {
                        const today = new Date();
                        setStartDate(salonDate(today));
                        setStartTime('00:00');
                        setEndDate(salonDate(today));
                        setEndTime('23:59');
                        setReason('Full day blocked');
                        setIsRecurring(false);
                        setShowForm(true);
                    }}
                    className="flex-1 px-4 py-4 border border-neutral-200 rounded-md hover:bg-neutral-50 transition-colors text-sm font-medium text-neutral-700 min-h-[48px]"
                >
                    Block Full Day
                </button>
                <button
                    onClick={() => {
                        const today = new Date();
                        const nextWeek = new Date(today);
                        nextWeek.setDate(nextWeek.getDate() + 7);
                        setStartDate(salonDate(today));
                        setStartTime('00:00');
                        setEndDate(salonDate(nextWeek));
                        setEndTime('23:59');
                        setReason('Vacation');
                        setIsRecurring(false);
                        setShowForm(true);
                    }}
                    className="flex-1 px-4 py-4 border border-neutral-200 rounded-md hover:bg-neutral-50 transition-colors text-sm font-medium text-neutral-700 min-h-[48px]"
                >
                    Block Vacation
                </button>
                <button
                    onClick={() => {
                        const today = new Date();
                        setStartDate(salonDate(today));
                        setStartTime('12:00');
                        setEndDate(salonDate(today));
                        setEndTime('13:00');
                        setReason('Lunch break');
                        setIsRecurring(true);
                        setRecurrencePattern('DAILY');
                        setShowForm(true);
                    }}
                    className="flex-1 px-4 py-4 border border-neutral-200 rounded-md hover:bg-neutral-50 transition-colors text-sm font-medium text-neutral-700 min-h-[48px]"
                >
                    Block Lunch Break
                </button>
            </div>

            {/* Create Form */}
            {showForm && (
                <div className="bg-neutral-50 border border-neutral-200 rounded-sm p-6">
                    <p className="text-xs text-neutral-500 mb-4">All blocked dates and times use San Antonio Central Time.</p>
                    <div className="grid grid-cols-1 gap-4 mb-4 min-[480px]:grid-cols-2">
                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                                Start Date
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                                Start Time
                            </label>
                            <input
                                type="time"
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                                End Date
                            </label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                                End Time
                            </label>
                            <input
                                type="time"
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                            />
                        </div>
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                            Reason
                        </label>
                        <input
                            type="text"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g., Holiday, Lunch Break, Personal Time"
                            className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                        />
                    </div>

                    <div className="mb-4 flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={isRecurring}
                            onChange={(e) => setIsRecurring(e.target.checked)}
                            className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
                        />
                        <label className="text-sm text-neutral-700">
                            Recurring block
                        </label>
                    </div>

                    {isRecurring && (
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                                Recurrence Pattern
                            </label>
                            <select
                                value={recurrencePattern}
                                onChange={(e) => setRecurrencePattern(e.target.value)}
                                className="w-full px-3 py-2 border border-neutral-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                            >
                                <option value="">Select pattern</option>
                                <option value="DAILY">Daily</option>
                                <option value="WEEKLY">Weekly</option>
                                <option value="MONTHLY">Monthly</option>
                            </select>
                        </div>
                    )}

                    {formError && <p role="alert" className="mb-4 text-sm text-red-700">{formError}</p>}

                    {booked && (
                        <div role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                            <p className="font-semibold">
                                {booked === "unknown"
                                    ? "We couldn’t check if clients are booked then."
                                    : booked.length === 1 ? "A client is already booked then" : `${booked.length} clients are already booked then`}
                            </p>
                            {booked !== "unknown" && (
                                <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                                    {booked.map(client => (
                                        <li key={client.appointmentId} className="break-words">
                                            <span className="font-medium">{client.customerName}</span> · {formatDateTime(client.startDateTime)}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <p className="mt-2">Blocking this time stops new bookings. It doesn’t cancel or move anyone.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button onClick={() => setBooked(null)} variant="outline" className="min-h-11">Go back</Button>
                                <Button onClick={() => void createBlockedSlot(true)} disabled={saving} className="min-h-11 bg-neutral-900 hover:bg-neutral-800">
                                    {saving ? 'Saving...' : 'Block anyway'}
                                </Button>
                            </div>
                        </div>
                    )}

                    {!booked && <div className="flex gap-2">
                        <Button
                            onClick={() => void createBlockedSlot()}
                            disabled={saving}
                            className="bg-neutral-900 hover:bg-neutral-800"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                'Save Block'
                            )}
                        </Button>
                        <Button
                            onClick={() => setShowForm(false)}
                            variant="outline"
                        >
                            Cancel
                        </Button>
                    </div>}
                </div>
            )}

            {/* Blocked Slots List */}
            {loading ? (
                <div className="flex justify-center items-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-neutral-400" />
                </div>
            ) : blockedSlots.length === 0 ? (
                <div className="text-center py-12 bg-neutral-50 border border-neutral-200 rounded-sm">
                    <Calendar className="h-12 w-12 text-neutral-300 mx-auto mb-4" />
                    <p className="text-neutral-500 mb-2">No blocked dates</p>
                    <p className="text-sm text-neutral-400">Tap "Add Blocked Date" to block time when you're unavailable</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {blockedSlots.map((slot) => (
                        <div
                            key={slot.id}
                            className="flex items-center justify-between p-4 bg-white border border-neutral-200 rounded-sm hover:shadow-sm transition"
                        >
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-3 mb-2">
                                    <span className="font-medium text-neutral-900">{slot.reason}</span>
                                    {slot.isRecurring && (
                                        <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded">
                                            {slot.recurrencePattern}
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-col gap-1 text-sm text-neutral-600 sm:flex-row sm:items-center sm:gap-4">
                                    <div className="flex items-center gap-1">
                                        <Calendar className="h-4 w-4" />
                                        {formatDateTime(slot.startDateTime)}
                                    </div>
                                    <span className="hidden sm:inline">→</span>
                                    <div className="flex items-center gap-1">
                                        <Clock className="h-4 w-4" />
                                        {formatDateTime(slot.endDateTime)}
                                    </div>
                                </div>
                                {slot.createdByName && (
                                    <div className="text-xs text-neutral-500 mt-1">
                                        Created by {slot.createdByName}
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={() => deleteBlockedSlot(slot.id)}
                                aria-label={`Remove ${slot.reason}, ${formatDateTime(slot.startDateTime)}`}
                                className="ml-3 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-red-200 px-3 text-sm font-medium text-red-700 hover:bg-red-50 transition"
                            >
                                <Trash2 className="h-4 w-4" />
                                Remove
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
