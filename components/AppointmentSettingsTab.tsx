"use client";

import { useState, useEffect, useRef } from "react";
import { AdminAlert, AdminButton, AdminCard, AdminCardHeader, AdminField, AdminLoadError, AdminLoading, AdminSwitch } from "@/components/admin/AdminUI";
import { API_BASE_URL } from "@/lib/config/api";

type AppointmentSettings = {
    version: number;
    slotDurationMinutes: number;
    advanceBookingDays: number;
    maxAppointmentsPerSlot: number;
    requireApproval: boolean;
    allowSameDayBooking: boolean;
    bufferTimeBetweenAppointments: number;
    timezone: string;
};

export default function AppointmentSettingsTab() {
    const [settings, setSettings] = useState<AppointmentSettings>({
        version: 0,
        slotDurationMinutes: 60,
        advanceBookingDays: 60,
        maxAppointmentsPerSlot: 1,
        requireApproval: true,
        allowSameDayBooking: true,
        bufferTimeBetweenAppointments: 0,
        timezone: "America/Chicago"
    });
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const loadedRef = useRef(loaded);
    loadedRef.current = loaded;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;

    const updateSetting = <K extends keyof AppointmentSettings>(key: K, value: AppointmentSettings[K]) => {
        setSettings(previous => ({ ...previous, [key]: value }));
        window.dispatchEvent(new CustomEvent('unsavedChanges', { detail: { hasChanges: true } }));
    };

    useEffect(() => {
        fetchSettings();

        // Listen for save trigger from parent
        const handleTriggerSave = (e: CustomEvent) => {
            if (e.detail.tab === 'settings') {
                saveSettings();
            }
        };

        window.addEventListener('triggerSave', handleTriggerSave as EventListener);

        return () => {
            window.removeEventListener('triggerSave', handleTriggerSave as EventListener);
        };
    }, []);

    const fetchSettings = async () => {
        setLoading(true);
        setLoaded(false);
        setError(null);
        try {
            // Fetch appointment settings
            const settingsResponse = await fetch(`${API_BASE_URL}/api/appointments/settings`, {
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!settingsResponse.ok) throw new Error("Could not load saved settings. Try again, or sign in again.");
            if (settingsResponse.ok) {
                setLoaded(true);
                const data = await settingsResponse.json();
                setSettings({
                    version: data.version ?? 0,
                    slotDurationMinutes: data.slotDurationMinutes,
                    advanceBookingDays: data.advanceBookingDays,
                    maxAppointmentsPerSlot: data.maxAppointmentsPerSlot || 1,
                    requireApproval: data.requireApproval,
                    allowSameDayBooking: data.allowSameDayBooking,
                    bufferTimeBetweenAppointments: data.bufferTimeBetweenAppointments ?? 0,
                    timezone: "America/Chicago"
                });
            }
        } catch (error) {
            setLoaded(false);
            setError(error instanceof Error ? error.message : 'Could not load saved settings.');
        } finally {
            setLoading(false);
        }
    };

    const saveSettings = async () => {
        if (!loadedRef.current) return;
        const currentSettings = settingsRef.current;
        setSaving(true);
        setError(null);
        setSuccess(false);

        // Notify parent of save status
        window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: true, error: null, success: false } }));

        try {
            const settingsResponse = await fetch(`${API_BASE_URL}/api/appointments/settings`, {
                method: 'PUT',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ ...currentSettings, timezone: "America/Chicago" })
            });

            if (settingsResponse.status === 409) {
                await fetchSettings();
                throw new Error("Someone else changed these settings. The saved values have been reloaded. Make your change again and save.");
            }
            if (!settingsResponse.ok) {
                const errorData = await settingsResponse.json().catch(() => ({}));
                throw new Error(errorData.error || 'The settings could not be saved. Try again.');
            }

            const updatedSettings = await settingsResponse.json();
            setSettings(previous => ({ ...previous, version: updatedSettings.version ?? previous.version, timezone: "America/Chicago" }));

            setSuccess(true);
            window.dispatchEvent(new CustomEvent('unsavedChanges', { detail: { hasChanges: false } }));
            setTimeout(() => setSuccess(false), 3000);
            
            // Dispatch event to notify booking calendar to refresh
            window.dispatchEvent(new CustomEvent('settingsUpdated', { 
                detail: { 
                    slotDurationMinutes: currentSettings.slotDurationMinutes
                }
            }));
            
            // Dispatch event to sync global capacity to all slots in AvailabilitySchedule
            window.dispatchEvent(new CustomEvent('globalCapacityChanged', { 
                detail: { 
                    maxAppointmentsPerSlot: currentSettings.maxAppointmentsPerSlot
                }
            }));

            window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: null, success: true } }));
        } catch (error) {
            console.error('Error saving settings:', error);
            const errorMessage = error instanceof Error ? error.message : 'The settings could not be saved. Try again.';
            setError(errorMessage);
            window.dispatchEvent(new CustomEvent('saveStatus', { detail: { saving: false, error: errorMessage, success: false } }));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <AdminLoading label="Loading booking rules…" />;
    if (!loaded) return <AdminLoadError onRetry={() => void fetchSettings()}>{error || 'Could not load saved settings.'}</AdminLoadError>;

    const numberSetting = (key: 'advanceBookingDays' | 'maxAppointmentsPerSlot', max: number) => ({ type: "number", min: 1, max, value: settings[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => updateSetting(key, parseInt(e.target.value) || 1), className: "admin-input" });
    const toggles = [
        { key: 'requireApproval', label: 'Approve bookings yourself', help: 'On: new bookings wait for your approval. Off: they are approved as soon as the deposit is paid. Requests you already have don’t change.' },
        { key: 'allowSameDayBooking', label: 'Allow same-day booking', help: 'Off: customers must book at least one day ahead.' },
    ] as const;

    return (
        <fieldset disabled={saving} className="min-w-0 space-y-5">
            {error && <AdminAlert tone="error">{error}</AdminAlert>}
            {success && <AdminAlert tone="success">Settings saved.</AdminAlert>}
            <AdminCard>
                <AdminCardHeader title="Booking rules" description="How booking works for your customers." actions={<AdminButton variant="primary" onClick={saveSettings} loading={saving}>Save settings</AdminButton>} />
                <div className="admin-card-body grid gap-5 sm:grid-cols-2">
                    <AdminField label="Time between start times" hint="Customers can choose a start time this often.">
                        <select value={settings.slotDurationMinutes} onChange={(e) => updateSetting('slotDurationMinutes', parseInt(e.target.value))} className="admin-input">
                            <option value={15}>15 minutes</option>
                            <option value={30}>30 minutes</option>
                            <option value={45}>45 minutes</option>
                            <option value={60}>1 hour</option>
                            <option value={90}>1 hour 30 minutes</option>
                            <option value={120}>2 hours</option>
                            <option value={180}>3 hours</option>
                        </select>
                    </AdminField>
                    <AdminField label="Break after each appointment" hint="Kept free before the next booking.">
                        <select value={settings.bufferTimeBetweenAppointments} onChange={e => updateSetting('bufferTimeBetweenAppointments', Number(e.target.value))} className="admin-input">
                            {[0, 15, 30, 45, 60].map(value => <option key={value} value={value}>{value ? `${value} minutes` : "No break"}</option>)}
                        </select>
                    </AdminField>
                    <AdminField label="Days customers can book ahead" hint="From 1 to 365 days."><input {...numberSetting('advanceBookingDays', 365)} /></AdminField>
                    <AdminField label="Customers per start time" hint="From 1 to 10 people."><input {...numberSetting('maxAppointmentsPerSlot', 10)} /></AdminField>
                </div>
                <ul className="divide-y divide-line border-t border-line">
                    {toggles.map(({ key, label, help }) => <li key={key} className="flex items-start justify-between gap-6 px-4 py-4 sm:px-5"><div><p className="font-medium">{label}</p><p className="max-w-prose text-soft">{help}</p></div><AdminSwitch label={label} checked={settings[key]} onChange={value => updateSetting(key, value)} /></li>)}
                </ul>
            </AdminCard>
        </fieldset>
    );
}
