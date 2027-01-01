"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminField, AdminListDetail, AdminLoadError, AdminLoading, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { DraftFooter, DraftList, InsertDetail } from "@/components/MessageDraftParts";
import {
  friendlyTemplate,
  friendlyVariableLabel,
  technicalTemplate,
} from "@/lib/message-template-labels";

type SmsDraft = {
  templateKey: string;
  displayName: string;
  description: string;
  category: string;
  smsTemplate: string;
  customized: boolean;
  version: number;
  updatedBy?: string;
  availableVariables: string[];
};
const samples: Record<string, string> = {
  customerFirstName: "Sariah",
  customerFullName: "Sariah Yable",
  serviceName: "Bohemian Box Braids",
  appointmentDate: "Saturday, November 14, 2026",
  appointmentTime: "9:30 AM CT",
  appointmentDay: "Saturday, November 14",
  appointmentShortDate: "November 14",
  depositAmount: "$50.00",
  remainingBalance: "$130.00",
  managementUrl: "https://ahbraiding.com/manage/example",
  paymentUrl: "https://ahbraiding.com/pay/example",
  salonName: "AH Braiding Salon",
  salonPhone: "(210) 812-8121",
  salonEmail: "adjiashairbraiding@gmail.com",
  website: "https://ahbraiding.com",
  reason: "Scheduling availability",
  paymentOutcome: "Your deposit remains non-refundable.",
  feeAmount: "$108.00",
  paymentReference: "pi_example",
  customerEmail: "sariah@example.com",
  customerPhone: "(210) 555-0123",
  adminBookingsUrl: "https://ahbraiding.com/admin?section=bookings",
  customerCancellationReason: "Schedule changed",
};
const preview = (value: string) =>
  technicalTemplate(value).replace(
    /\{\{([A-Za-z][A-Za-z0-9]*)}}/g,
    (_, key: string) => samples[key] ?? "",
  );

export default function SmsDraftAdmin() {
  const [items, setItems] = useState<SmsDraft[]>([]),
    [key, setKey] = useState(""),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [restoring, setRestoring] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [variableToInsert, setVariableToInsert] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const selected = items.find((item) => item.templateKey === key) ?? null;
  const dirty = Boolean(
    selected && message !== friendlyTemplate(selected.smsTemplate),
  );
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
      const response = await fetch(`${API_BASE_URL}/api/admin/sms-templates`, {
        headers: headers(),
        cache: "no-store",
      });
      const body = await response.json().catch(() => []);
      if (!response.ok)
        throw new Error(
          body.message || body.error || "The text messages could not be loaded.",
        );
      setItems(body);
      setKey((current) => current || body[0]?.templateKey || "");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The text messages could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (selected) {
      setMessage(friendlyTemplate(selected.smsTemplate));
      setVariableToInsert(selected.availableVariables[0] ?? "");
      setSaved(false);
    }
  }, [key, selected?.version]);
  const grouped = useMemo(
    () =>
      items.reduce<Record<string, SmsDraft[]>>((all, item) => {
        (all[item.category] ??= []).push(item);
        return all;
      }, {}),
    [items],
  );
  const choose = async (next: string) => {
    if (next === key) return;
    if (
      dirty && !(await confirmDiscard("your changes to this text message"))
    )
      return;
    setKey(next);
  };
  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/sms-templates/${selected.templateKey}`,
        {
          method: "PUT",
          headers: headers(),
          body: JSON.stringify({
            smsTemplate: technicalTemplate(message),
            version: selected.version,
          }),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          body.message || body.error || "The text message could not be saved. Try again.",
        );
      setItems((values) =>
        values.map((value) =>
          value.templateKey === body.templateKey ? body : value,
        ),
      );
      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The text message could not be saved. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };
  const restore = async () => {
    if (!selected || !(await confirmAction({ title: "Restore the original wording?", description: "Your edited version of this text message will be replaced.", confirmLabel: "Restore original", danger: true })))
      return;
    setRestoring(true);
    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/sms-templates/${selected.templateKey}/restore-default`,
        { method: "POST", headers: headers() },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          body.message || body.error || "The original wording could not be restored. Try again.",
        );
      setItems((values) =>
        values.map((value) =>
          value.templateKey === body.templateKey ? body : value,
        ),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The original wording could not be restored. Try again.",
      );
    } finally {
      setRestoring(false);
    }
  };
  const insert = (variable: string) => {
    const area = ref.current,
      token = `[${friendlyVariableLabel(variable)}]`;
    if (!area) {
      setMessage((value) => value + token);
      return;
    }
    const start = area.selectionStart,
      end = area.selectionEnd;
    setMessage((value) => value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + token.length, start + token.length);
    });
  };
  if (loading) return <AdminLoading label="Loading text messages…" />;
  if (error && !selected) return <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>;
  if (!selected) return <AdminCard><AdminEmptyState title="No text messages are set up" /></AdminCard>;

  return (
    <AdminCard className="overflow-hidden">
      <AdminListDetail backLabel="All text messages" list={<DraftList groups={grouped} selectedKey={key} onChoose={(next) => void choose(next)} />}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="admin-section-title">{selected.displayName}</h2>
            <p className="text-soft">{selected.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {saved && !dirty ? <AdminBadge tone="success">Saved</AdminBadge> : dirty && <AdminBadge tone="warning">Not saved</AdminBadge>}
            <AdminButton variant="primary" onClick={() => void save()} disabled={!dirty} loading={saving}>{saving ? "Saving…" : "Save"}</AdminButton>
          </div>
        </div>
        {error && <AdminAlert tone="error" className="mt-4">{error}</AdminAlert>}
        <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <AdminField label="Message" required hint={`${message.length} characters. Words in [brackets] are filled in for each customer.`}>
              <textarea ref={ref} value={message} maxLength={1600} rows={9} onChange={(event) => { setMessage(event.target.value); setSaved(false); }} className="admin-input resize-y" />
            </AdminField>
            <InsertDetail variables={selected.availableVariables} value={variableToInsert} onChange={setVariableToInsert} onInsert={insert} />
          </div>
          <div>
            <p className="admin-label">Preview</p>
            <div className="rounded-md bg-subtle p-4"><p className="admin-card whitespace-pre-wrap p-3 [overflow-wrap:anywhere]">{preview(message)}</p><p className="admin-meta mt-3">Shown with example customer details.</p></div>
          </div>
        </div>
        <DraftFooter customized={selected.customized} updatedBy={selected.updatedBy} restoring={restoring} onRestore={() => void restore()} />
      </AdminListDetail>
    </AdminCard>
  );
}
