"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminField, AdminListDetail, AdminLoadError, AdminLoading, AdminSegmented, confirmAction, confirmDiscard } from "@/components/admin/AdminUI";
import { DraftFooter, DraftList, InsertDetail } from "@/components/MessageDraftParts";
import {
  friendlyTemplate,
  friendlyVariableLabel,
  technicalTemplate,
} from "@/lib/message-template-labels";

type EmailDraft = {
  templateKey: string;
  displayName: string;
  description: string;
  category: string;
  subjectTemplate: string;
  bodyTemplate: string;
  customized: boolean;
  enabled: boolean;
  version: number;
  updatedBy?: string;
  updatedAt?: string;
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
  managementUrl: "https://ahbraiding.com/manage-appointment/example",
  paymentUrl: "https://ahbraiding.com/pay-deposit/example",
  salonName: "AH Braiding Salon",
  salonPhone: "(210) 812-8121",
  salonEmail: "adjiashairbraiding@gmail.com",
  website: "https://ahbraiding.com",
  reason: "Scheduling availability",
  feeAmount: "$108.00",
  paymentReference: "pi_example",
  customerEmail: "sariah@example.com",
  customerPhone: "(210) 555-0123",
  adminBookingsUrl: "https://ahbraiding.com/admin?section=bookings",
  customerCancellationReason: "Schedule changed",
};

const renderSample = (value: string) =>
  technicalTemplate(value).replace(
    /\{\{([A-Za-z][A-Za-z0-9]*)}}/g,
    (_, key: string) => samples[key] ?? "",
  );

export default function EmailDraftAdmin() {
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [variableToInsert, setVariableToInsert] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const selected =
    drafts.find((item) => item.templateKey === selectedKey) ?? null;
  const dirty = Boolean(
    selected &&
    (subject !== friendlyTemplate(selected.subjectTemplate) ||
      body !== friendlyTemplate(selected.bodyTemplate)),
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
      const response = await fetch(
        `${API_BASE_URL}/api/admin/email-templates`,
        { headers: headers(), cache: "no-store" },
      );
      const payload = await response.json().catch(() => []);
      if (!response.ok)
        throw new Error(
          payload.message ||
            payload.error ||
            "The emails could not be loaded.",
        );
      const next = payload as EmailDraft[];
      setDrafts(next);
      setSelectedKey((current) => current || next[0]?.templateKey || "");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The emails could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!selected) return;
    setSubject(friendlyTemplate(selected.subjectTemplate));
    setBody(friendlyTemplate(selected.bodyTemplate));
    setVariableToInsert(selected.availableVariables[0] ?? "");
    setSaved(false);
    setPreview(false);
  }, [selectedKey, selected?.version]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const grouped = useMemo(
    () =>
      drafts.reduce<Record<string, EmailDraft[]>>((result, item) => {
        (result[item.category] ??= []).push(item);
        return result;
      }, {}),
    [drafts],
  );

  const choose = async (key: string) => {
    if (key === selectedKey) return;
    if (
      dirty && !(await confirmDiscard("your changes to this email"))
    )
      return;
    setSelectedKey(key);
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/email-templates/${selected.templateKey}`,
        {
          method: "PUT",
          headers: headers(),
          body: JSON.stringify({
            subjectTemplate: technicalTemplate(subject),
            bodyTemplate: technicalTemplate(body),
            enabled: true,
            version: selected.version,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          payload.message ||
            payload.error ||
            "The email could not be saved. Try again.",
        );
      setDrafts((items) =>
        items.map((item) =>
          item.templateKey === payload.templateKey ? payload : item,
        ),
      );
      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The email could not be saved. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const restore = async () => {
    if (
      !selected ||
      !(await confirmAction({ title: "Restore the original wording?", description: "Your edited version of this email will be replaced.", confirmLabel: "Restore original", danger: true }))
    )
      return;
    setRestoring(true);
    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/email-templates/${selected.templateKey}/restore-default`,
        { method: "POST", headers: headers() },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          payload.message ||
            payload.error ||
            "The original wording could not be restored. Try again.",
        );
      setDrafts((items) =>
        items.map((item) =>
          item.templateKey === payload.templateKey ? payload : item,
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

  const insertVariable = (variable: string) => {
    const textarea = bodyRef.current;
    const token = `[${friendlyVariableLabel(variable)}]`;
    if (!textarea) {
      setBody((value) => `${value}${token}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    setBody((value) => `${value.slice(0, start)}${token}${value.slice(end)}`);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    });
  };

  if (loading) return <AdminLoading label="Loading emails…" />;
  if (error && !selected) return <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>;
  if (!selected) return <AdminCard><AdminEmptyState title="No emails are set up" /></AdminCard>;

  return (
    <AdminCard className="overflow-hidden">
      <AdminListDetail backLabel="All emails" list={<DraftList groups={grouped} selectedKey={selectedKey} onChoose={(key) => void choose(key)} />}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="admin-section-title">{selected.displayName}</h2>
            <p className="text-soft">{selected.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {saved && !dirty ? <AdminBadge tone="success">Saved</AdminBadge> : dirty && <AdminBadge tone="warning">Not saved</AdminBadge>}
            <AdminSegmented label="Edit or preview" value={preview ? "preview" : "edit"} onChange={(value) => setPreview(value === "preview")} options={[{ value: "edit", label: "Edit" }, { value: "preview", label: "Preview" }]} />
            <AdminButton variant="primary" onClick={() => void save()} disabled={!dirty} loading={saving}>{saving ? "Saving…" : "Save"}</AdminButton>
          </div>
        </div>
        {error && <AdminAlert tone="error" className="mt-4">{error}</AdminAlert>}

        {preview ? (
          <div className="mt-5 rounded-md bg-subtle p-3 sm:p-6">
            <article className="admin-card mx-auto max-w-xl p-5 sm:p-8">
              <p className="admin-meta">Subject</p>
              <h3 className="admin-section-title">{renderSample(subject)}</h3>
              <div className="mt-5 whitespace-pre-wrap border-t border-line pt-5 leading-6">{renderSample(body)}</div>
              <div className="mt-5 rounded-md bg-subtle p-4"><p className="font-medium">Appointment details</p><p className="text-soft">Saturday, November 14, 2026, 9:30 AM CT</p><p className="text-soft">Bohemian Box Braids</p></div>
            </article>
            <p className="admin-meta mt-3 text-center">Shown with example customer details.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <AdminField label="Subject" required>
              <input value={subject} maxLength={255} onChange={(event) => { setSubject(event.target.value); setSaved(false); }} className="admin-input" />
            </AdminField>
            <AdminField label="Message" required hint="Words in [brackets] are filled in for each customer.">
              <textarea ref={bodyRef} value={body} maxLength={12000} onChange={(event) => { setBody(event.target.value); setSaved(false); }} rows={14} className="admin-input resize-y" />
            </AdminField>
            <InsertDetail variables={selected.availableVariables} value={variableToInsert} onChange={setVariableToInsert} onInsert={insertVariable} />
          </div>
        )}
        <DraftFooter customized={selected.customized} updatedBy={selected.updatedBy} restoring={restoring} onRestore={() => void restore()} />
      </AdminListDetail>
    </AdminCard>
  );
}
