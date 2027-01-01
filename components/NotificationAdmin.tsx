"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Mail } from "lucide-react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminListDetail, AdminListItem, AdminLoadError, AdminLoading, AdminPagination, AdminRefresh, AdminSearch, StatusBadge } from "@/components/admin/AdminUI";
import { formatSalonDateTime, plural } from "@/lib/admin-format";
import { formatServerTime } from "@/lib/server-time";

type Status = {
  checkedAt: string;
  application: string;
  database: string;
  stripe: boolean;
  email: boolean;
  sms: boolean;
  pendingNotifications: number;
  failedNotifications: number;
};
type Notification = {
  id: number;
  appointmentId: number;
  customerId: number;
  customerName: string;
  serviceName?: string;
  appointmentDateTime: string;
  channel: "EMAIL" | "SMS";
  recipient: string;
  subject?: string;
  body: string;
  status: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
};
type Page = {
  content: Notification[];
  totalElements: number;
  totalPages: number;
  number: number;
};

export default function NotificationAdmin() {
  const [system, setSystem] = useState<Status | null>(null);
  const [items, setItems] = useState<Notification[]>([]);
  const [status, setStatus] = useState("ALL");
  const [channel, setChannel] = useState("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null,
  );
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(
    null,
  );
  const [error, setError] = useState("");
  const headers = () => {
    const token = getAuthToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };
  const read = async <T,>(response: Response): Promise<T> => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(body.error || body.message || "That did not work. Try again.");
    return body as T;
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        status,
        channel,
        query: query.trim(),
        page: String(page),
        size: "100",
      });
      const [health, notifications] = await Promise.all([
        read<Status>(
          await fetch(`${API_BASE_URL}/api/admin/system-status`, {
            headers: headers(),
            cache: "no-store",
          }),
        ),
        read<Page>(
          await fetch(`${API_BASE_URL}/api/admin/notifications?${params}`, {
            headers: headers(),
            cache: "no-store",
          }),
        ),
      ]);
      setSystem(health);
      setItems(notifications.content);
      setTotalPages(notifications.totalPages);
      setTotal(notifications.totalElements);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The delivery history could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [channel, page, query, status]);
  useEffect(() => {
    void load();
  }, [load]);

  const retry = async (id: number) => {
    setRetrying(id);
    setError("");
    try {
      await read(
        await fetch(`${API_BASE_URL}/api/admin/notifications/${id}/retry`, {
          method: "POST",
          headers: headers(),
        }),
      );
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The message could not be sent again. Try again later.",
      );
    } finally {
      setRetrying(null);
    }
  };

  const downloadEmailPdf = (message: Notification) => {
    const printWindow = window.open("", "_blank", "width=900,height=1100");
    if (!printWindow) {
      setError("Your browser blocked the PDF window. Allow pop-ups and try again.");
      return;
    }

    const safeName = `${message.customerName}-${message.subject || "email"}`
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();

    printWindow.opener = null;
    printWindow.document.open();
    printWindow.document.write(message.body);
    printWindow.document.close();
    printWindow.document.title = safeName || `email-${message.id}`;

    const print = () => {
      printWindow.focus();
      printWindow.print();
    };
    if (printWindow.document.readyState === "complete") {
      window.setTimeout(print, 250);
    } else {
      printWindow.addEventListener("load", () => window.setTimeout(print, 250), {
        once: true,
      });
    }
  };

  const services = system
    ? ([
        ["Website server", system.application === "AVAILABLE"],
        ["Database", system.database === "AVAILABLE"],
        ["Card payments", system.stripe],
        ["Email", system.email],
        ["Text messages", system.sms],
      ] as const)
    : [];

  const customers = useMemo(() => {
    const groups = new Map<number, Notification[]>();
    items.forEach((item) =>
      groups.set(item.customerId, [
        ...(groups.get(item.customerId) ?? []),
        item,
      ]),
    );
    return Array.from(groups.entries()).map(([customerId, messages]) => ({
      customerId,
      messages,
    }));
  }, [items]);
  const selectedCustomer =
    customers.find((group) => group.customerId === selectedCustomerId) ?? null;
  const selectedMessage =
    selectedCustomer?.messages.find((item) => item.id === selectedMessageId) ??
    selectedCustomer?.messages[0] ??
    null;

  const openCustomer = (group: {
    customerId: number;
    messages: Notification[];
  }) => {
    setSelectedCustomerId(group.customerId);
    setSelectedMessageId(group.messages[0]?.id ?? null);
  };

  // "Sent" only means the texting service accepted it; the phone company confirms later. Emails are never confirmed.
  const shownStatus = (item: Notification) => item.channel === "SMS" && item.status === "SENT" ? "UNCONFIRMED" : item.status;
  const messageType = (item: Notification) => item.channel === "EMAIL" ? "Email" : "Text";
  const filtered = Boolean(query) || status !== "ALL" || channel !== "ALL";

  return (
    <div className="space-y-5">
      {error && !selectedCustomer && <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>}
      {system && (
        <AdminCard>
          <AdminCardHeader title="Services" description={system.failedNotifications || system.pendingNotifications ? `${plural(system.failedNotifications, "message")} failed, ${system.pendingNotifications} waiting to be sent` : "No failed or waiting messages"} actions={<AdminRefresh loading={loading} onClick={() => void load()} />} />
          <ul className="admin-card-body grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
            {services.map(([label, available]) => <li key={label} className="flex items-center justify-between gap-2 lg:block"><p>{label}</p><AdminBadge tone={available ? "success" : "warning"} className="lg:mt-1">{available ? "Working" : "Not available"}</AdminBadge></li>)}
          </ul>
        </AdminCard>
      )}
      <div className="admin-toolbar">
        <AdminSearch label="Search by customer, email or phone" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        <select aria-label="Show by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }} className="admin-input">
          <option value="ALL">All statuses</option>
          <option value="FAILED">Failed</option>
          <option value="PENDING">Pending</option>
          <option value="PROCESSING">Processing</option>
          <option value="SENT">Sent</option>
          <option value="DELIVERED">Delivered</option>
        </select>
        <select aria-label="Show by type" value={channel} onChange={(event) => { setChannel(event.target.value); setPage(0); }} className="admin-input">
          <option value="ALL">Emails and texts</option>
          <option value="EMAIL">Emails</option>
          <option value="SMS">Texts</option>
        </select>
      </div>
      <AdminCard>
        {loading && items.length === 0 ? <AdminLoading label="Loading messages…" /> : items.length === 0 ? !error && <AdminEmptyState icon={<Mail />} title={filtered ? "No messages found" : "No messages yet"} description={filtered ? "Try a different search or filter." : "Messages sent to customers will appear here."} /> : (
          <ul className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
            {customers.map((group) => {
              const latest = group.messages[0];
              const sent = group.messages.filter(item => item.status === "SENT" || item.status === "DELIVERED").length;
              const failed = group.messages.filter(item => item.status === "FAILED").length;
              const waiting = group.messages.length - sent - failed;
              const appointments = new Set(group.messages.map(item => item.appointmentId)).size;
              const email = group.messages.find(item => item.channel === "EMAIL")?.recipient;
              const phone = group.messages.find(item => item.channel === "SMS")?.recipient;
              return (
                <li key={group.customerId} className="grid gap-3 px-4 py-3.5 sm:px-5 lg:grid-cols-[1fr_1.2fr_12rem_auto] lg:items-center">
                  <div className="min-w-0"><p className="font-medium">{latest.customerName}</p><p className="text-soft">{plural(group.messages.length, "message")}, {plural(appointments, "appointment")}</p></div>
                  <div className="min-w-0 text-soft">{email && <p className="truncate">{email}</p>}{phone && <p>{phone}</p>}<p className="admin-meta">Latest {formatServerTime(latest.createdAt)}</p></div>
                  <div className="flex flex-wrap gap-1.5">
                    {sent > 0 && <AdminBadge tone="success">{sent} sent</AdminBadge>}
                    {failed > 0 && <AdminBadge tone="error">{failed} failed</AdminBadge>}
                    {waiting > 0 && <AdminBadge tone="warning">{waiting} waiting</AdminBadge>}
                  </div>
                  <AdminButton size="sm" onClick={() => openCustomer(group)} className="justify-self-start">View messages</AdminButton>
                </li>
              );
            })}
          </ul>
        )}
      </AdminCard>
      {items.length > 0 && <AdminPagination label="Message pages" page={page} totalPages={totalPages} disabled={loading} summary={`${plural(customers.length, "customer")}, ${plural(total, "message")}`} onChange={setPage} />}

      {selectedCustomer && selectedMessage && (
        <AdminDialog drawer size="xl" title={selectedMessage.customerName} description={plural(selectedCustomer.messages.length, "message")} onClose={() => setSelectedCustomerId(null)} bodyClassName="!p-0">
          <AdminListDetail backLabel="All messages" className="min-h-full" list={selectedCustomer.messages.map(item => (
            <AdminListItem key={item.id} current={selectedMessage.id === item.id} onClick={() => setSelectedMessageId(item.id)}>
              <span className="flex items-center justify-between gap-2"><span className="font-medium">{messageType(item)}</span><StatusBadge status={shownStatus(item)} /></span>
              <span className="mt-1 line-clamp-2 text-soft">{item.subject || item.body}</span>
              <span className="admin-meta mt-1 block">Appointment {item.appointmentId} · {formatServerTime(item.createdAt)}</span>
            </AdminListItem>
          ))}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="admin-section-title">{selectedMessage.subject || "Text message"}</h3>
                <p className="text-soft [overflow-wrap:anywhere]">To {selectedMessage.recipient}</p>
                <p className="admin-meta mt-1">{selectedMessage.serviceName || "Appointment"} · {formatSalonDateTime(selectedMessage.appointmentDateTime)}</p>
                <div className="mt-2 flex items-center gap-2"><StatusBadge status={shownStatus(selectedMessage)} /><span className="admin-meta">{plural(selectedMessage.attempts, "attempt")}</span></div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {selectedMessage.channel === "EMAIL" && <AdminButton onClick={() => downloadEmailPdf(selectedMessage)}><Download />Save as PDF</AdminButton>}
                {selectedMessage.status !== "SENT" && selectedMessage.status !== "DELIVERED" && <AdminButton variant="primary" loading={retrying === selectedMessage.id} onClick={() => void retry(selectedMessage.id)}>Send again</AdminButton>}
              </div>
            </div>
            {error && <AdminAlert tone="error" className="mt-4">{error}</AdminAlert>}
            {shownStatus(selectedMessage) === "UNCONFIRMED" && <AdminAlert tone="info" className="mt-4">The phone company has not confirmed that this text arrived.</AdminAlert>}
            {selectedMessage.lastError && <AdminAlert tone="error" className="mt-4">This message was not delivered. {selectedMessage.lastError}</AdminAlert>}
            <div className="mt-5">
              {selectedMessage.channel === "EMAIL"
                ? <iframe title="Email content" sandbox="" srcDoc={selectedMessage.body} className="min-h-[35rem] w-full rounded-md border border-line bg-white" />
                : <div className="rounded-md bg-subtle p-4"><p className="admin-card max-w-md whitespace-pre-wrap p-3 [overflow-wrap:anywhere]">{selectedMessage.body}</p></div>}
            </div>
          </AdminListDetail>
        </AdminDialog>
      )}
    </div>
  );
}
