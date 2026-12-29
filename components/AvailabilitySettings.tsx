"use client";

import { useState, useEffect, useRef } from "react";
import { AdminButton, AdminDialog, AdminPage, AdminPageHeader, AdminSaveBar, AdminTabs } from "@/components/admin/AdminUI";
import AvailabilitySchedule from "./AvailabilitySchedule";
import BlockTimeModal from "./BlockTimeModal";
import AppointmentSettingsTab from "./AppointmentSettingsTab";

type Tab = 'hours' | 'blocked' | 'settings';

export default function AvailabilitySettings() {
    const [activeTab, setActiveTab] = useState<Tab>('hours');
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
    const [pendingTab, setPendingTab] = useState<Tab | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const saveAndSwitch = useRef(false);

    // Listen for unsaved changes events from child components
    useEffect(() => {
        const handleUnsavedChanges = (e: CustomEvent) => {
            setHasUnsavedChanges(e.detail.hasChanges);
        };

        const handleSaveStatus = (e: CustomEvent) => {
            setSaving(e.detail.saving || false);
            setSaveError(e.detail.error || null);
            if (e.detail.success && saveAndSwitch.current) {
                saveAndSwitch.current = false;
                setHasUnsavedChanges(false);
                setShowUnsavedWarning(false);
                setPendingTab(current => {
                    if (current) setActiveTab(current);
                    return null;
                });
            }
        };

        window.addEventListener('unsavedChanges', handleUnsavedChanges as EventListener);
        window.addEventListener('saveStatus', handleSaveStatus as EventListener);

        return () => {
            window.removeEventListener('unsavedChanges', handleUnsavedChanges as EventListener);
            window.removeEventListener('saveStatus', handleSaveStatus as EventListener);
        };
    }, []);

    const handleSave = () => {
        // Dispatch save event to the active tab
        window.dispatchEvent(new CustomEvent('triggerSave', { detail: { tab: activeTab } }));
    };

    const handleTabChange = (tab: Tab) => {
        if (hasUnsavedChanges) {
            setPendingTab(tab);
            setShowUnsavedWarning(true);
        } else {
            setActiveTab(tab);
        }
    };

    const confirmTabChange = () => {
        setHasUnsavedChanges(false);
        setShowUnsavedWarning(false);
        if (pendingTab) {
            setActiveTab(pendingTab);
            setPendingTab(null);
        }
    };

    const cancelTabChange = () => {
        setShowUnsavedWarning(false);
        setPendingTab(null);
    };

    const saveBeforeTabChange = () => {
        saveAndSwitch.current = true;
        setShowUnsavedWarning(false);
        window.dispatchEvent(new CustomEvent('triggerSave', { detail: { tab: activeTab } }));
    };

    return (
        <AdminPage>
            <AdminPageHeader title="Availability" description="Choose when customers can book. All times are San Antonio (Central) time." />
            <AdminTabs label="Availability" value={activeTab} onChange={handleTabChange} tabs={[
                { value: 'hours', label: 'Weekly hours' },
                { value: 'blocked', label: 'Blocked dates' },
                { value: 'settings', label: 'Booking rules' },
            ]} />

            {activeTab === 'hours' && <AvailabilitySchedule key="hours" onManageBlockedDates={() => handleTabChange('blocked')} />}
            {activeTab === 'blocked' && <BlockTimeModal key="blocked" />}
            {activeTab === 'settings' && <AppointmentSettingsTab key="settings" />}

            {/* Booking rules has its own save button. */}
            {activeTab === 'hours' && (hasUnsavedChanges || saving || saveError) && <AdminSaveBar className="admin-savebar-sticky" saving={saving} error={saveError} onSave={handleSave} />}

            {showUnsavedWarning && (
                <AdminDialog role="alertdialog" size="md" title="Save your changes first?" description="You have changes on this tab that are not saved." onClose={cancelTabChange} footer={<>
                    <AdminButton onClick={cancelTabChange}>Keep editing</AdminButton>
                    <AdminButton variant="danger" onClick={confirmTabChange}>Discard changes</AdminButton>
                    <AdminButton variant="primary" onClick={saveBeforeTabChange} loading={saving}>Save and continue</AdminButton>
                </>} />
            )}
        </AdminPage>
    );
}
