"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Mail, MessageCircle, Phone } from "lucide-react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminButton, AdminCard, AdminEmptyState, AdminField, AdminListDetail, AdminListItem, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminRefresh, AdminSearch, AdminTabs } from "@/components/admin/AdminUI";
import { formatServerTime, parseServerTime } from "@/lib/server-time";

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

const EMAIL_SUBJECTS = {
  CHAT: "Your message to AH Braiding",
  APPLICATION: "Your application to AH Braiding",
  WAITLIST: "Your AH Braiding class request",
} as const;


const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return `${words[0]?.[0] ?? ""}${words.length > 1 ? words[words.length - 1][0] : ""}`.toUpperCase();
};

const matches = (item: Item, search: string) => {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  if ([item.name, item.email, item.phone, item.preview].some((text) => text?.toLowerCase().includes(query))) return true;
  // "2105550142" also finds "(210) 555-0142".
  return /^[\d\s()+.-]+$/.test(query) && /\d/.test(query) && (item.phone ?? "").replace(/\D/g, "").includes(query.replace(/\D/g, ""));
};

const inChicago = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleString("en-US", { ...options, timeZone: "America/Chicago" });
const calendarDay = (date: Date) => Date.parse(`${inChicago(date, { year: "numeric", month: "long", day: "numeric" })} UTC`);

/** The heading an item goes under, and the short time written beside its name. */
const whenOf = (createdAt: string, now: Date) => {
  const sent = parseServerTime(createdAt);
  if (!sent) return { group: "Earlier", time: "" };
  const daysAgo = Math.round((calendarDay(now) - calendarDay(sent)) / 86_400_000);
  if (daysAgo <= 1) return { group: daysAgo === 1 ? "Yesterday" : "Today", time: inChicago(sent, { hour: "numeric", minute: "2-digit" }) };
  return { group: "Earlier", time: inChicago(sent, { month: "short", day: "numeric", ...(daysAgo > 180 ? { year: "numeric" } : {}) }) };
};

const groupByWhen = (items: Item[], now: Date) => {
  const groups: { label: string; items: { item: Item; time: string }[] }[] = [];
  items.forEach((item) => {
    const { group, time } = whenOf(item.createdAt, now);
    const last = groups[groups.length - 1];
    if (last?.label === group) last.items.push({ item, time });
    else groups.push({ label: group, items: [{ item, time }] });
  });
  return groups;
};

const emailLink = (item: Item, reply: string) =>
  `mailto:${encodeURIComponent(item.email).replace("%40", "@")}?subject=${encodeURIComponent(EMAIL_SUBJECTS[item.kind])}${reply.trim() ? `&body=${encodeURIComponent(reply.trim().replace(/\r?\n/g, "\r\n"))}` : ""}`;
// "?&body=" is the form both iPhones and Android phones understand.
const textLink = (item: Item, reply: string) =>
  `sms:${item.phone.replace(/[^+\d]/g, "")}${reply.trim() ? `?&body=${encodeURIComponent(reply.trim())}` : ""}`;

export default function AdminInbox({ onUnreadCountChange }: { onUnreadCountChange?: (count: number) => void }) {
  const [tab, setTab] = useState<"ALL" | "UNREAD" | Item["kind"]>("ALL");
  const [search, setSearch] = useState("");
  // Replies being written, kept for each person while you look at others.
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [chats, setChats] = useState<Chat[]>([]),
    [applications, setApplications] = useState<Application[]>([]),
    [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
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
  const unreadCount = [...chats, ...applications, ...waitlist].filter((entry) => !entry.read).length;
  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [unreadCount, onUnreadCountChange]);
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
        // The open message stays in the Unread list, even though opening it marks it read.
        .filter((item) => tab === "ALL" || (tab === "UNREAD" ? !item.read || item.key === selected : item.kind === tab))
        .filter((item) => matches(item, search))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [chats, applications, waitlist, tab, search, selected],
  );
  const current =
    items.find((item) => item.key === selected) ?? items[0] ?? null;
  const patchApplication = async (
    id: number,
    body: Record<string, unknown>,
  ) => {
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
    }
  };
  const patchWaitlist = async (id: number, body: Record<string, unknown>) => {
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
  const nothingLoaded = !chats.length && !applications.length && !waitlist.length;
  const header = <AdminPageHeader
    title="Inbox"
    description={nothingLoaded ? "Website messages, braider applications and the class waitlist." : unreadCount ? `${unreadCount} unread` : "You have read everything."}
    actions={<>
      {!nothingLoaded && <AdminSearch label="Search the inbox" value={search} onChange={(event) => { setSearch(event.target.value); setSelected(null); }} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />}
      <AdminRefresh loading={loading} onClick={() => void load()} />
    </>}
  />;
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
          { value: "UNREAD", label: "Unread", count: unreadCount },
          { value: "CHAT", label: "Website messages", count: chats.length },
          { value: "APPLICATION", label: "Braider applications", count: applications.length },
          { value: "WAITLIST", label: "Class waitlist", count: waitlist.length },
        ]}
      />
      <AdminCard className="overflow-hidden">
        {!current ? (
          search.trim() ? <AdminEmptyState icon={<Inbox />} title="Nothing matches your search" description="Try another name, phone number or word." action={<AdminButton onClick={() => setSearch("")}>Clear search</AdminButton>} />
            : tab === "UNREAD" ? <AdminEmptyState icon={<Inbox />} title="You have read everything" description="New messages will appear here." />
            : <AdminEmptyState icon={<Inbox />} title="Nothing here yet" description="New messages will appear here." />
        ) : (
          <AdminListDetail
            key={`${tab} ${search}`}
            backLabel="All messages"
            className="lg:h-[calc(100dvh-19rem)] lg:min-h-[28rem] lg:*:overflow-y-auto"
            list={groupByWhen(items, new Date()).map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="admin-meta border-b border-line bg-subtle px-4 py-2 font-medium">{group.label}</h2>
                {group.items.map(({ item, time }) => (
                  <AdminListItem key={item.key} current={current.key === item.key} onClick={() => void open(item)}>
                    <span className="flex items-start gap-3">
                      <Initials name={item.name} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate ${item.read ? "font-medium" : "font-semibold"}`}>{item.name}</span>
                          <span className="admin-meta shrink-0">{time}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-soft">{item.preview}</span>
                          {!item.read && <span className="size-2 shrink-0 rounded-full bg-info" role="img" aria-label="Unread" />}
                        </span>
                        <span className="admin-meta mt-1 block">{KIND_LABELS[item.kind]}</span>
                      </span>
                    </span>
                  </AdminListItem>
                ))}
              </section>
            ))}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Initials name={current.name} />
                <div className="min-w-0">
                  <h2 className="admin-section-title">{current.name}</h2>
                  <p className="admin-meta mt-0.5">{KIND_LABELS[current.kind]} · {formatServerTime(current.createdAt)}</p>
                  {/* The forms below have their own email and phone boxes. */}
                  {current.chat && <p className="mt-1 break-words text-soft">{[current.phone, current.email].filter(Boolean).join(" · ")}</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* Only website messages have a reply box. For the others, the email and text buttons are here. */}
                {!current.chat && current.email && <a href={emailLink(current, "")} className="admin-button admin-button-secondary"><Mail aria-hidden="true" />Email</a>}
                {!current.chat && current.phone && <a href={textLink(current, "")} className="admin-button admin-button-secondary"><MessageCircle aria-hidden="true" />Text</a>}
                {current.phone && <a href={`tel:${current.phone}`} className="admin-button admin-button-secondary"><Phone aria-hidden="true" />Call</a>}
              </div>
            </div>
            <div className="mt-5 space-y-5">
              {current.chat && <>
                <p className="w-fit max-w-prose whitespace-pre-wrap break-words rounded-md bg-fill px-4 py-3 leading-6">{current.chat.message}</p>
                {current.chat.imageUrl && <img src={`${API_BASE_URL}${current.chat.imageUrl}`} alt="Sent by the customer" className="max-h-[32rem] max-w-full rounded-md border border-line object-contain" />}
              </>}
              {current.application && <ApplicationView application={current.application} />}
              {current.waitlist && <WaitlistView entry={current.waitlist} />}
              {current.chat && <ReplyBox item={current} reply={replies[current.key] ?? ""} onChange={(reply) => setReplies((values) => ({ ...values, [current.key]: reply }))} />}
            </div>
          </AdminListDetail>
        )}
      </AdminCard>
    </AdminPage>
  );
}

const Initials = ({ name }: { name: string }) => <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-soft">{initials(name)}</span>;

function ReplyBox({ item, reply, onChange }: { item: Item; reply: string; onChange: (reply: string) => void }) {
  return <div className="border-t border-line pt-5">
    <div className="max-w-xl">
      <AdminField label="Reply" hint="Opens your email or texts with this reply filled in. You press send there."><textarea value={reply} onChange={(event) => onChange(event.target.value)} rows={4} className="admin-input" /></AdminField>
      <div className="mt-3 flex flex-wrap gap-2">
        {item.email && <a href={emailLink(item, reply)} className="admin-button admin-button-secondary"><Mail aria-hidden="true" />Open in email</a>}
        {item.phone && <a href={textLink(item, reply)} className="admin-button admin-button-secondary"><MessageCircle aria-hidden="true" />Open in texts</a>}
      </div>
    </div>
  </div>;
}

/** What someone sent, laid out like the form they filled in. It is for reading only, so these are not real inputs. */
const FilledForm = ({ children }: { children: React.ReactNode }) => <dl className="grid max-w-2xl gap-4 sm:grid-cols-2">{children}</dl>;

const FilledField = ({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) => (
  <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
    <dt className="admin-label">{label}</dt>
    <dd className="flex min-h-[var(--admin-control)] items-center rounded-md border border-line-strong bg-subtle px-3 py-2"><span className="min-w-0 [overflow-wrap:anywhere]">{children || "—"}</span></dd>
  </div>
);

function ApplicationView({ application }: { application: Application }) {
  return <FilledForm>
    <FilledField label="First name">{application.firstName}</FilledField>
    <FilledField label="Last name">{application.lastName}</FilledField>
    <FilledField label="Email">{application.email}</FilledField>
    <FilledField label="Phone">{application.phone}</FilledField>
    <FilledField label="Years of braiding experience">{application.yearsOfExperience}</FilledField>
    <FilledField label="Specialties">{application.specialties}</FilledField>
    <FilledField label="Availability" wide>{application.availability}</FilledField>
    {application.portfolio && <FilledField label="Portfolio" wide><a className="admin-link" href={application.portfolio} target="_blank" rel="noreferrer">{application.portfolio}</a></FilledField>}
    <div className="sm:col-span-2">
      <dt className="admin-label">Photos of their work</dt>
      <dd>{application.photos.length > 0
        ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{application.photos.map((src, index) => <img key={index} src={src} alt={`Work photo ${index + 1}`} className="aspect-square w-full rounded-md border border-line object-cover" />)}</div>
        : <p className="text-soft">No photos sent.</p>}</dd>
    </div>
  </FilledForm>;
}

function WaitlistView({ entry }: { entry: WaitlistEntry }) {
  return <FilledForm>
    <FilledField label="Name" wide>{entry.name}</FilledField>
    <FilledField label="Phone">{entry.phone}</FilledField>
    <FilledField label="Email">{entry.email}</FilledField>
    <FilledField label="Class" wide>{entry.className}</FilledField>
  </FilledForm>;
}
