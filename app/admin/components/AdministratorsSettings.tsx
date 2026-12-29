"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { formatServerTime } from "@/lib/server-time";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminDialog, AdminEmptyState, AdminField, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, RequiredNote, confirmAction } from "@/components/admin/AdminUI";

type Administrator = { id:number; firstName:string; lastName:string; email:string; role:string; status:string; passwordConfigured:boolean; lastLogin:string; invitedAt:string };

export function AdministratorsSettings() {
  const [items, setItems] = useState<Administrator[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<number | "invite" | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ firstName:"", lastName:"", email:"" });

  const load = async () => { setLoading(true); try { setItems(await apiClient("/api/admin/administrators")); } catch(e:any) { setError(e.message); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, []);
  const action = async (id:number, path:string, options:RequestInit={method:"POST"}) => { setBusy(id); setError(""); try { await apiClient(`/api/admin/administrators/${id}/${path}`, options); await load(); } catch(e:any) { setError(e.message); } finally { setBusy(null); } };
  const invite = async () => { setBusy("invite"); setError(""); try { await apiClient("/api/admin/administrators/invite", {method:"POST", body:JSON.stringify(form)}); setOpen(false); setForm({firstName:"",lastName:"",email:""}); await load(); } catch(e:any) { setError(e.message); } finally { setBusy(null); } };

  const setStatus = async (item: Administrator) => {
    const disable = item.status !== "DISABLED";
    if (disable && !(await confirmAction({ title: `Disable ${item.firstName} ${item.lastName}?`, description: "They will no longer be able to sign in to the admin. You can reactivate them at any time.", confirmLabel: "Disable", danger: true }))) return;
    await action(item.id, "status", { method: "PATCH", body: JSON.stringify({ status: disable ? "DISABLED" : "ACTIVE" }) });
  };

  return <AdminPage>
    <AdminPageHeader title="Administrators" description="Choose who can manage appointments, services and availability." actions={<AdminButton variant="primary" onClick={() => { setError(""); setOpen(true); }}><Plus />Add administrator</AdminButton>} />
    {error && !open && (items.length ? <AdminAlert tone="error">{error}</AdminAlert> : <AdminLoadError onRetry={() => { setError(""); void load(); }}>{error}</AdminLoadError>)}
    {(items.length > 0 || loading || !error || open) && <AdminCard>
      {loading && items.length === 0 ? <AdminLoading label="Loading administrators…" />
        : items.length === 0 ? <AdminEmptyState title="No administrators yet" description="Invite someone to share access to the salon admin." />
        : <ul className="divide-y divide-line">{items.map(item => (
          <li key={item.id} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">{item.firstName} {item.lastName}<AdminBadge tone={item.status === "ACTIVE" ? "success" : item.status === "PENDING" ? "warning" : "neutral"}>{item.status === "PENDING" ? "Invitation sent" : item.status === "DISABLED" ? "Disabled" : "Active"}</AdminBadge></p>
              <p className="truncate text-soft">{item.email}</p>
              <p className="admin-meta mt-0.5">{item.lastLogin ? `Last signed in ${formatServerTime(item.lastLogin)}` : "Has not signed in yet"}</p>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <AdminButton size="sm" disabled={busy === item.id} onClick={() => action(item.id, item.status === "PENDING" ? "resend-invitation" : "send-password-reset")}>{item.status === "PENDING" ? "Resend invitation" : "Send password reset"}</AdminButton>
              <AdminButton size="sm" variant={item.status === "DISABLED" ? "secondary" : "danger"} disabled={busy === item.id} onClick={() => void setStatus(item)}>{item.status === "DISABLED" ? "Reactivate" : "Disable"}</AdminButton>
            </div>
          </li>
        ))}</ul>}
    </AdminCard>}
    {open && <AdminDialog size="sm" title="Add administrator" description="They will get an email with a link to create their password." busy={busy === "invite"} onClose={() => setOpen(false)} onSubmit={event => { event.preventDefault(); void invite(); }} bodyClassName="space-y-4" footer={<>
      <AdminButton type="button" disabled={busy === "invite"} onClick={() => setOpen(false)}>Cancel</AdminButton>
      <AdminButton type="submit" variant="primary" loading={busy === "invite"}>Send invitation</AdminButton>
    </>}>
      {error && <AdminAlert tone="error">{error}</AdminAlert>}
      <AdminField label="First name" required><input required autoComplete="off" value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })} className="admin-input" /></AdminField>
      <AdminField label="Last name" required><input required autoComplete="off" value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} className="admin-input" /></AdminField>
      <AdminField label="Email" required><input required type="email" autoComplete="off" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="admin-input" /></AdminField>
      <RequiredNote />
    </AdminDialog>}
  </AdminPage>;
}
