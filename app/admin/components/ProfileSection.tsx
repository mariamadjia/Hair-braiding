"use client";

import { useState } from "react";
import { authApi } from "@/lib/api/auth";
import { formatServerTime, parseServerTime } from "@/lib/server-time";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDetails, AdminField, AdminPage, AdminPageHeader, AdminPasswordInput } from "@/components/admin/AdminUI";

interface ProfileSectionProps {
    adminName: string;
    adminEmail?: string;
    memberSince?: string | null;
    lastLogin?: string | null;
}

export function ProfileSection({ adminName, adminEmail = "admin@example.com", memberSince, lastLogin }: ProfileSectionProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        firstName: adminName.split(" ")[0] || "",
        lastName: adminName.split(" ")[1] || "",
        email: adminEmail,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
    });
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const handleSave = async () => {
        setIsSaving(true);
        setMessage(null);

        // Validate passwords if changing
        if (formData.newPassword) {
            if (formData.newPassword !== formData.confirmPassword) {
                setMessage({ type: "error", text: "The new passwords do not match." });
                setIsSaving(false);
                return;
            }
            if (formData.newPassword.length < 12) {
                setMessage({ type: "error", text: "Use at least 12 characters for the new password." });
                setIsSaving(false);
                return;
            }
            if (!formData.currentPassword) {
                setMessage({ type: "error", text: "Enter your current password." });
                setIsSaving(false);
                return;
            }
        }

        try {
            if (!formData.newPassword) {
                setMessage({ type: "error", text: "Enter a new password first." });
                return;
            }
            const response = await authApi.changePassword({
                oldPassword: formData.currentPassword,
                newPassword: formData.newPassword,
            });
            setMessage({ type: "success", text: response.message });
            window.setTimeout(() => { window.location.href = "/admin"; }, 1200);
        } catch (error: any) {
            setMessage({ type: "error", text: error?.message || "Your password could not be changed. Try again." });
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancel = () => {
        setIsEditing(false);
        setFormData({
            firstName: adminName.split(" ")[0] || "",
            lastName: adminName.split(" ")[1] || "",
            email: adminEmail,
            currentPassword: "",
            newPassword: "",
            confirmPassword: "",
        });
        setMessage(null);
    };

    const password = (field: "currentPassword" | "newPassword" | "confirmPassword", autoComplete: string) => (
        <AdminPasswordInput required autoComplete={autoComplete} value={formData[field]} onChange={event => setFormData({ ...formData, [field]: event.target.value })} />
    );

    return (
        <AdminPage narrow>
            <AdminPageHeader title="Profile" description="Your administrator account and password." />
            {message && !isEditing && <AdminAlert tone={message.type}>{message.text}</AdminAlert>}

            <AdminCard>
                <AdminCardHeader title="Account" />
                <AdminDetails className="admin-card-body sm:grid-cols-3" items={[
                    ["Name", adminName],
                    ["Email", adminEmail],
                    ["Role", "Administrator"],
                    ["Status", <AdminBadge key="status" tone="success">Active</AdminBadge>],
                    ["Member since", parseServerTime(memberSince)?.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/Chicago" }) ?? "—"],
                    ["Last signed in", formatServerTime(lastLogin)],
                ]} />
            </AdminCard>

            <AdminCard>
                <AdminCardHeader title="Password" description={isEditing ? "You will be asked to sign in again afterwards." : "Use a password you do not use anywhere else."} actions={!isEditing && <AdminButton onClick={() => setIsEditing(true)}>Change password</AdminButton>} />
                {isEditing && (
                    <form className="admin-card-body space-y-4" onSubmit={event => { event.preventDefault(); void handleSave(); }}>
                        <div className="max-w-sm space-y-4">
                            <AdminField label="Current password" required>{password("currentPassword", "current-password")}</AdminField>
                            <AdminField label="New password" required hint="At least 12 characters. A phrase you can remember works well.">{password("newPassword", "new-password")}</AdminField>
                            <AdminField label="Confirm new password" required>{password("confirmPassword", "new-password")}</AdminField>
                        </div>
                        {message && <AdminAlert tone={message.type}>{message.text}</AdminAlert>}
                        <div className="flex gap-2">
                            <AdminButton type="submit" variant="primary" loading={isSaving}>{isSaving ? "Saving…" : "Save password"}</AdminButton>
                            <AdminButton type="button" onClick={handleCancel} disabled={isSaving}>Cancel</AdminButton>
                        </div>
                    </form>
                )}
            </AdminCard>
        </AdminPage>
    );
}
