"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Mail, MessageCircle, Phone } from "lucide-react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminButton, AdminCard, AdminDetails, AdminEmptyState, AdminField, AdminListDetail, AdminListItem, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminRefresh, AdminTabs } from "@/components/admin/AdminUI";
import { formatServerTime } from "@/lib/server-time";

type Chat = {
  id: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  message: string;
  imageUrl?: string;
  createdAt: string;
  read: boolean;
};
type Application = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  yearsOfExperience: string;
  specialties: string;
  availability: string;
  portfolio?: string;
  status: string;
  read: boolean;
  adminNotes?: string;
  createdAt: string;
  photos: string[];
};
type WaitlistEntry = {
  id: number;
  name: string;
  email: string;
  phone: string;
  className: string;
  status: string;
  read: boolean;
  adminNotes?: string;
  createdAt: string;
};
type Item = {
  key: string;
  kind: "CHAT" | "APPLICATION" | "WAITLIST";
  id: number;
  name: string;
  email: string;
  phone: string;
  preview: string;
  createdAt: string;
  read: boolean;
  chat?: Chat;
  application?: Application;
  waitlist?: WaitlistEntry;
};

const KIND_LABELS = {
  CHAT: "Website message",
  APPLICATION: "Braider application",
  WAITLIST: "Class waitlist",
} as const;
export default function AdminInbox({ onUnreadCountChange }: { onUnreadCountChange?: (count: number) => void }) {
  const [tab, setTab] = useState<"ALL" | Item["kind"]>("ALL");
  const [chats, setChats] = useState<Chat[]>([]),
    [applications, setApplications] = useState<Application[]>([]),
    [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const headers = () => {
    const token = getAuthToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [chatResponse, applicationResponse, waitlistResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/chat/messages`, {
          headers: headers(),
          cache: "no-store",
        }),
        fetch(`${API_BASE_URL}/api/admin/braider-applications`, {
          headers: headers(),
          cache: "no-store",
        }),
        fetch(`${API_BASE_URL}/api/admin/class-waitlist`, {
          headers: headers(),
          cache: "no-store",
        }),
      ]);
      if (!chatResponse.ok || !applicationResponse.ok)
        throw new Error("The inbox could not be loaded.");
      setChats(await chatResponse.json());
      setApplications(await applicationResponse.json());
      // Messages and applications stay usable if only the waitlist fails.
      if (!waitlistResponse.ok)
        throw new Error("The class waitlist could not be loaded.");
      setWaitlist(await waitlistResponse.json());
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "The inbox could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    onUnreadCountChange?.(
      chats.filter((chat) => !chat.read).length +
        applications.filter((application) => !application.read).length +
        waitlist.filter((entry) => !entry.read).length,
    );
  }, [applications, chats, waitlist, onUnreadCountChange]);
  const items = useMemo<Item[]>(
    () =>
      [
        ...chats.map((chat) => ({
          key: `CHAT-${chat.id}`,
          kind: "CHAT" as const,
          id: chat.id,
          name: chat.customerName,
          email: chat.customerEmail,
          phone: chat.customerPhone,
          preview: chat.message,
          createdAt: chat.createdAt,
          read: chat.read,
          chat,
        })),
        ...applications.map((application) => ({
          key: `APPLICATION-${application.id}`,
          kind: "APPLICATION" as const,
          id: application.id,
          name: `${application.firstName} ${application.lastName}`,
          email: application.email,
          phone: application.phone,
          preview: `${application.yearsOfExperience} experience · ${application.specialties}`,
          createdAt: application.createdAt,
          read: application.read,
          application,
        })),
        ...waitlist.map((entry) => ({
          key: `WAITLIST-${entry.id}`,
          kind: "WAITLIST" as const,
          id: entry.id,
          name: entry.name,
          email: entry.email,
          phone: entry.phone,
          preview: entry.className,
          createdAt: entry.createdAt,
          read: entry.read,
          waitlist: entry,
        })),
      ]
        .filter((item) => tab === "ALL" || item.kind === tab)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [chats, applications, waitlist, tab],
  );
  const current =
    items.find((item) => item.key === selected) ?? items[0] ?? null;
  const patchApplication = async (
    id: number,
    body: Record<string, unknown>,
  ) => {
    setSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/braider-applications/${id}`,
        { method: "PATCH", headers: headers(), body: JSON.stringify(body) },
      );
      if (!response.ok) throw new Error("The application could not be updated. Try again.");
      const updated = await response.json();
      setApplications((values) =>
        values.map((value) => (value.id === id ? updated : value)),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The application could not be updated. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };
  const patchWaitlist = async (id: number, body: Record<string, unknown>) => {
    setSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/class-waitlist/${id}`,
        { method: "PATCH", headers: headers(), body: JSON.stringify(body) },
      );
      if (!response.ok) throw new Error();
      const updated = await response.json();
      setWaitlist((values) =>
        values.map((value) => (value.id === id ? updated : value)),
      );
    } catch {
      setError("The waitlist could not be updated. Try again.");
    } finally {
      setSaving(false);
    }
  };
  const open = async (item: Item) => {
    setSelected(item.key);
    if (item.read) return;
    if (item.kind === "CHAT") {
      await fetch(`${API_BASE_URL}/api/chat/messages/${item.id}/read`, {
        method: "PUT",
        headers: headers(),
      });
      setChats((values) =>
        values.map((value) =>
          value.id === item.id ? { ...value, read: true } : value,
        ),
      );
    } else if (item.kind === "WAITLIST")
      await patchWaitlist(item.id, { read: true });
    else await patchApplication(item.id, { read: true });
  };
  const header = <AdminPageHeader title="Inbox" description="Website messages, braider applications and the class waitlist." actions={<AdminRefresh loading={loading} onClick={() => void load()} />} />;
  const nothingLoaded = !chats.length && !applications.length && !waitlist.length;
  if (nothingLoaded && (loading || error))
    return <AdminPage>{header}{loading ? <AdminLoading label="Loading inbox…" /> : <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>}</AdminPage>;

  return (
    <AdminPage>
      {header}
      {error && <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>}
      <AdminTabs
        label="Inbox groups"
        value={tab}
        onChange={(value) => { setTab(value); setSelected(null); }}
        tabs={[
          { value: "ALL", label: "All", count: chats.length + applications.length + waitlist.length },
          { value: "CHAT", label: "Website messages", count: chats.length },
          { value: "APPLICATION", label: "Braider applications", count: applications.length },
          { value: "WAITLIST", label: "Class waitlist", count: waitlist.length },
        ]}
      />
      <AdminCard className="overflow-hidden">
        {!current ? <AdminEmptyState icon={<Inbox />} title="Nothing here yet" description="New messages will appear here." /> : (
          <AdminListDetail
            key={tab}
            backLabel="All messages"
            className="lg:h-[calc(100dvh-19rem)] lg:min-h-[28rem] lg:*:overflow-y-auto"
            list={items.map((item) => (
              <AdminListItem key={item.key} current={current.key === item.key} onClick={() => void open(item)}>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate ${item.read ? "font-medium" : "font-semibold"}`}>{item.name}</span>
                  {!item.read && <span className="size-2 shrink-0 rounded-full bg-info" role="img" aria-label="Unread" />}
                </span>
                <span className="mt-0.5 line-clamp-2 text-soft">{item.preview}</span>
                <span className="admin-meta mt-1 block">{KIND_LABELS[item.kind]} · {formatServerTime(item.createdAt)}</span>
              </AdminListItem>
            ))}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="admin-section-title">{current.name}</h2>
                <p className="admin-meta">{KIND_LABELS[current.kind]} · {formatServerTime(current.createdAt)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={`mailto:${current.email}`} className="admin-button admin-button-secondary"><Mail />Email</a>
                <a href={`sms:${current.phone}`} className="admin-button admin-button-secondary"><MessageCircle />Text</a>
                <a href={`tel:${current.phone}`} className="admin-button admin-button-secondary"><Phone />Call</a>
              </div>
            </div>
            <AdminDetails className="mt-4 border-t border-line pt-4" items={[["Email", current.email], ["Phone", current.phone]]} />
            <div className="mt-5 space-y-5">
              {current.chat && <>
                <div><h3 className="admin-meta">Message</h3><p className="mt-1 max-w-prose whitespace-pre-wrap leading-6">{current.chat.message}</p></div>
                {current.chat.imageUrl && <img src={`${API_BASE_URL}${current.chat.imageUrl}`} alt="Sent by the customer" className="max-h-[32rem] max-w-full rounded-md border border-line object-contain" />}
              </>}
              {current.application && <ApplicationView application={current.application} saving={saving} onPatch={(body) => void patchApplication(current.id, body)} />}
              {current.waitlist && <WaitlistView entry={current.waitlist} saving={saving} onPatch={(body) => void patchWaitlist(current.id, body)} />}
            </div>
          </AdminListDetail>
        )}
      </AdminCard>
    </AdminPage>
  );
}

type Patch = { saving: boolean; onPatch: (body: Record<string, unknown>) => void };

function StatusField({ value, options, saving, onPatch }: Patch & { value: string; options: [string, string][] }) {
  return <AdminField label="Status" className="max-w-xs"><select value={value} disabled={saving} onChange={(event) => onPatch({ status: event.target.value })} className="admin-input">{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></AdminField>;
}

function ApplicationView({ application, saving, onPatch }: Patch & { application: Application }) {
  return <>
    <AdminDetails items={[
      ["Experience", application.yearsOfExperience],
      ["Availability", application.availability],
      ["Specialties", application.specialties],
      ...(application.portfolio ? [["Portfolio", <a key="portfolio" className="admin-link" href={application.portfolio} target="_blank" rel="noreferrer">{application.portfolio}</a>] as [string, React.ReactNode]] : []),
    ]} />
    {application.photos.length > 0 && <div>
      <h3 className="admin-meta">Work photos</h3>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{application.photos.map((src, index) => <img key={index} src={src} alt={`Work photo ${index + 1}`} className="aspect-square w-full rounded-md border border-line object-cover" />)}</div>
    </div>}
    <StatusField value={application.status} saving={saving} onPatch={onPatch} options={[["NEW", "New"], ["REVIEWING", "Reviewing"], ["CONTACTED", "Contacted"], ["ACCEPTED", "Accepted"], ["DECLINED", "Declined"]]} />
    <PrivateNotes key={application.id} saved={application.adminNotes} saving={saving} onPatch={onPatch} />
  </>;
}

function WaitlistView({ entry, saving, onPatch }: Patch & { entry: WaitlistEntry }) {
  return <>
    <AdminDetails items={[["Class", entry.className]]} />
    <StatusField value={entry.status} saving={saving} onPatch={onPatch} options={[["NEW", "New"], ["CONTACTED", "Contacted"], ["ENROLLED", "Enrolled"], ["CLOSED", "Not interested"]]} />
    <PrivateNotes key={entry.id} saved={entry.adminNotes} saving={saving} onPatch={onPatch} />
  </>;
}

function PrivateNotes({ saved, saving, onPatch }: Patch & { saved?: string }) {
  const [notes, setNotes] = useState(saved ?? "");
  return <div className="max-w-xl">
    <AdminField label="Private notes" optional hint="Only administrators see these."><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} className="admin-input" /></AdminField>
    <AdminButton className="mt-3" loading={saving} disabled={notes === (saved ?? "")} onClick={() => onPatch({ adminNotes: notes })}>Save notes</AdminButton>
  </div>;
}
