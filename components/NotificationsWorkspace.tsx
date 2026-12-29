"use client";

import { useState } from "react";
import { AdminPage, AdminPageHeader, AdminTabs } from "@/components/admin/AdminUI";
import EmailDraftAdmin from "@/components/EmailDraftAdmin";
import SmsDraftAdmin from "@/components/SmsDraftAdmin";
import NotificationAdmin from "@/components/NotificationAdmin";

export default function NotificationsWorkspace() {
  const [tab, setTab] = useState<"email" | "sms" | "delivery">("email");
  return <AdminPage>
    <AdminPageHeader title="Notifications" description="Edit the messages customers receive and check that they were delivered." />
    <AdminTabs label="Notifications" value={tab} onChange={setTab} tabs={[{ value: "email", label: "Emails" }, { value: "sms", label: "Text messages" }, { value: "delivery", label: "Delivery history" }]} />
    {tab === "email" ? <EmailDraftAdmin /> : tab === "sms" ? <SmsDraftAdmin /> : <NotificationAdmin />}
  </AdminPage>;
}
