"use client";

/* The shared parts every admin page is built from. Their look is defined in admin.css. */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type HTMLAttributes, type InputHTMLAttributes, type MouseEvent as MouseEventOf, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, EllipsisVertical, Info, Loader2, Plus, RefreshCw, Search, TrendingDown, TrendingUp, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { paymentStatus, statusLabel, statusTone, type Tone } from "@/lib/admin-format";

export const adminUi = {
  label: "admin-label",
  input: "admin-input",
  helper: "admin-helper",
  primaryButton: "admin-button admin-button-primary",
  secondaryButton: "admin-button admin-button-secondary",
  dangerButton: "admin-button admin-button-danger",
  ghostButton: "admin-button admin-button-ghost",
  iconButton: "admin-icon-button",
  table: "admin-table",
} as const;

/* ---------- Page ---------- */

export function AdminPage({ narrow = false, className, ...props }: HTMLAttributes<HTMLElement> & { narrow?: boolean }) {
  return <main className={cn("admin-page", narrow && "admin-page-narrow", className)} {...props} />;
}

export function AdminPageHeader({ back, title, description, meta, actions, className }: {
  /** A link to the page above this one. */
  back?: { label: string; onClick: () => void };
  title: ReactNode;
  description?: ReactNode;
  /** Small print under the description, such as when the page was last updated. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("admin-page-header", className)}>
      <div>
        {back && <AdminButton variant="ghost" size="sm" onClick={back.onClick} className="-ml-2.5 mb-1"><ArrowLeft />{back.label}</AdminButton>}
        <h1 className="admin-page-title">{title}</h1>
        {description && <p className="admin-page-description">{description}</p>}
        {meta && <p className="admin-page-meta">{meta}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </header>
  );
}

export function AdminCard({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={cn("admin-card", className)} {...props} />;
}

export function AdminCardHeader({ title, description, actions, id, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; id?: string; className?: string }) {
  return (
    <div className={cn("admin-card-header", className)}>
      <div>
        <h2 id={id} className="admin-section-title">{title}</h2>
        {description && <p className="admin-text">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** One key figure. With onClick the whole card opens the related page. */
export function AdminStat({ label, value, note, trend, trendLabel, onClick }: { label: string; value: ReactNode; note?: ReactNode; trend?: number; trendLabel?: string; onClick?: () => void }) {
  const Trend = trend !== undefined && trend < 0 ? TrendingDown : TrendingUp;
  const body = <>
    <span className="block text-soft">{label}</span>
    <span className="admin-metric mt-1 block">{value}</span>
    {trend !== undefined && <span className={cn("admin-meta mt-1 flex items-center gap-1", trend > 0 && "text-success", trend < 0 && "text-error")}>
      {trend !== 0 && <Trend className="size-3.5" aria-hidden="true" />}<span className="sr-only">{trend < 0 ? "Down" : trend > 0 ? "Up" : ""}</span>{trend === 0 ? "No change" : `${Math.abs(trend)}%`} {trendLabel}
    </span>}
    {note && <span className="admin-meta mt-1 block">{note}</span>}
  </>;
  return onClick
    ? <button type="button" onClick={onClick} className="admin-card flex flex-col items-start justify-start p-4 text-left transition-colors hover:border-line-strong hover:bg-subtle">{body}</button>
    : <div className="admin-card p-4">{body}</div>;
}

export function AdminMeter({ label, percent, valueLabel, color = "bg-strong" }: { label: string; percent: number; valueLabel?: ReactNode; color?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3"><span className="min-w-0">{label}</span><span className="shrink-0 tabular-nums text-soft">{valueLabel ?? `${percent}%`}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-fill" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><div className={cn("h-full rounded-full", color)} style={{ width: `${percent}%` }} /></div>
    </div>
  );
}

/** Lines of money or other figures, with an optional total at the end. */
export function AdminSums({ rows, total, className }: { rows: (false | undefined | [label: ReactNode, value: ReactNode])[]; total?: [label: ReactNode, value: ReactNode]; className?: string }) {
  return (
    <dl className={cn("space-y-2 tabular-nums", className)}>
      {rows.map((row, index) => row && <div key={index} className="flex justify-between gap-4"><dt className="text-soft">{row[0]}</dt><dd>{row[1]}</dd></div>)}
      {total && <div className="flex justify-between gap-4 border-t border-line pt-2 font-semibold"><dt>{total[0]}</dt><dd>{total[1]}</dd></div>}
    </dl>
  );
}

/** Label and value pairs, such as "Role: Administrator". */
export function AdminDetails({ items, className }: { items: [label: ReactNode, value: ReactNode][]; className?: string }) {
  return <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-4", className)}>{items.map(([label, value], index) => <div key={index} className="min-w-0"><dt className="admin-meta">{label}</dt><dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{value}</dd></div>)}</dl>;
}

/** One line in a side panel: an icon, the main thing, and a smaller line under it. */
export function AdminLine({ icon, className, children }: { icon: ReactNode; className?: string; children: ReactNode }) {
  return <div className={cn("flex gap-3.5 py-3 [&>svg]:mt-0.5 [&>svg]:size-[1.0625rem] [&>svg]:shrink-0", className)}>{icon}<div className="min-w-0 [overflow-wrap:anywhere]">{children}</div></div>;
}

/* ---------- Buttons ---------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";

export function AdminButton({ variant = "secondary", size = "md", loading = false, className, disabled, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  /** Shows a spinner and blocks a second click. */
  loading?: boolean;
}) {
  return (
    <button className={cn("admin-button", `admin-button-${variant}`, size === "sm" && "admin-button-sm", className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A button with only an icon. The label is read aloud and shown on hover. */
export function AdminIconButton({ label, ghost = false, danger = false, size = "md", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; ghost?: boolean; danger?: boolean; size?: "md" | "sm" }) {
  return <button type="button" aria-label={label} title={label} className={cn("admin-icon-button", ghost && "admin-icon-button-ghost", danger && "admin-icon-button-danger", size === "sm" && "admin-icon-button-sm", className)} {...props} />;
}

export const AdminRefresh = ({ loading, onClick }: { loading: boolean; onClick: () => void }) => <AdminButton onClick={onClick} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />Refresh</AdminButton>;

/** The three-dot menu, or a named button when `text` is given. Its children are AdminMenuItem buttons. */
export function AdminMenu({ label, text, disabled, children }: { label: string; text?: string; disabled?: boolean; children: ReactNode }) {
  const [place, setPlace] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!place) return;
    root.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
    const onPointer = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setPlace(null); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setPlace(null); root.current?.querySelector("button")?.focus(); }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const items = Array.from(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? []);
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
    };
    document.addEventListener("mousedown", onPointer);
    // Before a window around the menu hears the key, so Escape closes only the menu.
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onPointer); document.removeEventListener("keydown", onKey, true); };
  }, [place]);
  const toggle = (event: MouseEventOf<HTMLButtonElement>) => {
    const { bottom, right } = event.currentTarget.getBoundingClientRect();
    setPlace(place ? null : cn(window.innerHeight - bottom < 260 ? "bottom-full mb-1" : "top-full mt-1", right < 248 ? "left-0" : "right-0"));
  };
  const trigger = { disabled, "aria-haspopup": "menu", "aria-expanded": Boolean(place), onClick: toggle } as const;
  return (
    <div ref={root} className={cn("relative", place && "z-30")}>
      {text ? <AdminButton type="button" title={label} {...trigger}>{text}<ChevronDown /></AdminButton> : <AdminIconButton label={label} {...trigger}><EllipsisVertical /></AdminIconButton>}
      {place && <div role="menu" aria-label={label} onClick={() => setPlace(null)} className={cn("admin-menu absolute w-60", place)}>{children}</div>}
    </div>
  );
}

export const AdminMenuItem = ({ danger = false, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) => <button type="button" role="menuitem" className={cn("admin-menu-item", danger && "admin-menu-item-danger", className)} {...props} />;

/** A card section that opens and closes. */
export function AdminFold({ title, description, badge, defaultOpen = false, children }: { title: ReactNode; description?: ReactNode; badge?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details className="admin-card admin-fold" open={defaultOpen}>
      <summary><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="admin-section-title">{title}</span>{badge}</span>{description && <span className="block text-soft">{description}</span>}</span><ChevronRight className="admin-fold-arrow size-4 text-faint" aria-hidden="true" /></summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

/* ---------- Photos ---------- */

/** One photo in an editor. The remove button is always visible, so it also works on touch screens. */
export function AdminPhoto({ src, alt, badge, onRemove, children, className }: { src: string; alt: string; badge?: ReactNode; onRemove?: () => void; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("relative size-24 shrink-0 overflow-hidden rounded-md border border-line bg-fill", className)}>
      <img src={src} alt={alt} className="size-full object-cover" />
      {badge && <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-xs font-medium text-white">{badge}</span>}
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${alt}`} title="Remove" className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/70 text-white hover:bg-black"><X className="size-3.5" /></button>}
      {children}
    </div>
  );
}

export function AdminAddPhoto({ label = "Add photo", busy = false, busyLabel = "Uploading…", multiple = false, accept = "image/*", disabled = false, onFiles, className }: { label?: string; busy?: boolean; busyLabel?: string; multiple?: boolean; accept?: string; disabled?: boolean; onFiles: (files: FileList) => void; className?: string }) {
  return (
    <label className={cn("admin-add-photo size-24 shrink-0", (busy || disabled) && "pointer-events-none opacity-60", className)}>
      {busy ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}<span className="text-xs">{busy ? busyLabel : label}</span>
      <input type="file" accept={accept} multiple={multiple} disabled={busy || disabled} className="sr-only" onChange={event => { if (event.target.files?.length) onFiles(event.target.files); event.target.value = ""; }} />
    </label>
  );
}

/* ---------- Fields ---------- */

export function AdminField({ label, required, optional, hint, error, className, children }: {
  label: ReactNode;
  required?: boolean;
  optional?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  /** One input, select or textarea. */
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <label className="block">
        <span className="admin-label">{label}{required && <RequiredMark />}{optional && <span className="admin-optional"> (optional)</span>}</span>
        {children}
      </label>
      {error ? <p role="alert" className="admin-field-error">{error}</p> : hint && <p className="admin-helper">{hint}</p>}
    </div>
  );
}

export const RequiredMark = () => <span className="admin-required" aria-hidden="true"> *</span>;
export const RequiredNote = () => <p className="admin-meta">Fields marked <span className="admin-required">*</span> are required.</p>;

/** A password box with a Show button. */
export function AdminPasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input type={shown ? "text" : "password"} className="admin-input pr-16" {...props} />
      <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 px-3 font-medium text-soft hover:text-ink">{shown ? "Hide" : "Show"}</button>
    </span>
  );
}

export function AdminSearch({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className={cn("admin-search", className)}><span className="sr-only">{label}</span><Search aria-hidden="true" /><input type="search" className="admin-input" placeholder={label} {...props} /></label>;
}

export function AdminSwitch({ checked, onChange, label, ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="admin-switch" onClick={() => onChange(!checked)} {...props} />;
}

/* ---------- Tabs ---------- */

type Choice<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; count?: number; disabled?: boolean };

export function AdminTabs<T extends string>({ tabs, value, onChange, label, className }: { tabs: readonly Choice<T>[]; value: T; onChange: (value: T) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn("admin-tabs", className)}>
      {tabs.map(tab => (
        <button key={tab.value} type="button" role="tab" aria-selected={value === tab.value} disabled={tab.disabled} onClick={() => onChange(tab.value)} className="admin-tab">
          {tab.icon}{tab.label}{tab.count !== undefined && <span className="admin-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A small either/or switch, such as list or calendar. */
export function AdminSegmented<T extends string>({ options, value, onChange, label, className }: { options: readonly Choice<T>[]; value: T; onChange: (value: T) => void; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("admin-segmented", className)}>
      {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} disabled={option.disabled} onClick={() => onChange(option.value)} className="admin-segment">{option.icon}{option.label}</button>)}
    </div>
  );
}

/* ---------- Status and messages ---------- */

export function AdminBadge({ tone = "neutral", className, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn("admin-badge", tone !== "neutral" && `admin-badge-${tone}`, className)} {...props} />;
}

export const StatusBadge = ({ status }: { status: string }) => <AdminBadge tone={statusTone(status)}>{statusLabel(status)}</AdminBadge>;
export const PaymentBadge = ({ status }: { status: string }) => { const { label, tone } = paymentStatus(status); return <AdminBadge tone={tone}>{label}</AdminBadge>; };

const ALERT_ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: AlertCircle, neutral: Info };

export function AdminAlert({ tone = "info", children, action, onDismiss, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; onDismiss?: () => void; className?: string }) {
  const Icon = ALERT_ICONS[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("admin-alert", `admin-alert-${tone}`, className)}>
      <Icon aria-hidden="true" /><div>{children}</div>
      {action}
      {onDismiss && <button type="button" aria-label="Dismiss message" onClick={onDismiss}><X className="mt-0.5 size-4" /></button>}
    </div>
  );
}

export function AdminEmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return <div className={cn("admin-empty-state", className)}>{icon}<h3>{title}</h3>{description && <p>{description}</p>}{action && <div>{action}</div>}</div>;
}

export function AdminLoading({ label = "Loading…", className }: { label?: string; className?: string }) {
  return <div role="status" className={cn("admin-loading", className)}><Loader2 className="size-4 animate-spin" aria-hidden="true" />{label}</div>;
}

/** A list with the opened item beside it. On phones and tablets, tapping an item opens it and a Back button returns to the list. */
export function AdminListDetail({ list, children, backLabel, className }: { list: ReactNode; children: ReactNode; backLabel: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("admin-list-detail", className)} data-open={open}>
      <div onClick={event => { if ((event.target as HTMLElement).closest(".admin-list-item")) setOpen(true); }}>{list}</div>
      <div><AdminButton size="sm" variant="ghost" onClick={() => setOpen(false)} className="-ml-2.5 mb-3 lg:hidden"><ArrowLeft />{backLabel}</AdminButton>{children}</div>
    </div>
  );
}

export function AdminListItem({ current, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { current: boolean }) {
  return <button type="button" aria-current={current} className="admin-list-item" {...props} />;
}

export function AdminPagination({ page, totalPages, summary, onChange, disabled = false, label, className }: { /** Counted from 0. */ page: number; totalPages: number; summary?: ReactNode; onChange: (page: number) => void; disabled?: boolean; label: string; className?: string }) {
  return (
    <div className={cn("admin-pagination", className)}>
      <p>{summary}{totalPages > 1 && <>{summary && " · "}Page {page + 1} of {totalPages}</>}</p>
      {totalPages > 1 && <nav aria-label={label}>
        <AdminButton size="sm" disabled={disabled || page === 0} onClick={() => onChange(Math.max(0, page - 1))}>Previous</AdminButton>
        <AdminButton size="sm" disabled={disabled || page >= totalPages - 1} onClick={() => onChange(Math.min(totalPages - 1, page + 1))}>Next</AdminButton>
      </nav>}
    </div>
  );
}

/** Shown when a page could not load its data. */
export const AdminLoadError = ({ children, onRetry }: { children: ReactNode; onRetry: () => void }) => <AdminAlert tone="error" action={<button type="button" onClick={onRetry} className="shrink-0 font-medium underline underline-offset-2">Try again</button>}>{children}</AdminAlert>;

/* ---------- Dialogs ---------- */

const openDialogs: symbol[] = [];
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], iframe, [tabindex]:not([tabindex="-1"])';

export type AdminDialogProps = {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  /** While true the dialog cannot be closed, so a save is not interrupted. */
  busy?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
  /** Opens as a panel on the right side instead of in the middle. */
  drawer?: boolean;
  /** Makes the dialog a form, so the Enter key submits it. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  role?: "dialog" | "alertdialog";
  footer?: ReactNode;
  /** Buttons beside the title. */
  actions?: ReactNode;
  bodyClassName?: string;
  children?: ReactNode;
};

export function AdminDialog({ title, description, onClose, busy = false, size = "md", drawer = false, onSubmit, role = "dialog", footer, actions, bodyClassName, children }: AdminDialogProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef({ onClose, busy });
  latest.current = { onClose, busy };

  useEffect(() => {
    const me = Symbol();
    openDialogs.push(me);
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== me || !panel.current) return;
      if (event.key === "Escape" && !latest.current.busy && !event.defaultPrevented) { event.preventDefault(); latest.current.onClose(); }
      if (event.key !== "Tab") return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openDialogs.splice(openDialogs.indexOf(me), 1);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  const content = <>
    <header className="admin-modal-header">
      <div>
        <h2 id={`${id}-title`} className="admin-section-title">{title}</h2>
        {description && <p id={`${id}-description`}>{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}<AdminIconButton label="Close" ghost size="sm" disabled={busy} onClick={onClose}><X /></AdminIconButton></div>
    </header>
    {children && <div className={cn("admin-modal-body", bodyClassName)}>{children}</div>}
    {footer && <footer className="admin-modal-footer">{footer}</footer>}
  </>;

  return createPortal(
    <div className="admin-shell">
      <div className={cn("admin-modal-overlay", drawer && "admin-drawer-overlay")} onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
        <div ref={panel} tabIndex={-1} role={role} aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined} className={cn("admin-modal", `admin-modal-${size}`)}>
          {onSubmit ? <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">{content}</form> : content}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Asking and telling, from anywhere ---------- */

export type ConfirmRequest = { title: string; description?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type Pending = ConfirmRequest & { answer: (yes: boolean) => void };
let showConfirm: ((request: Pending) => void) | null = null;
let showToast: ((message: string, tone: Tone) => void) | null = null;

/** Asks before something is lost. Resolves to true when the person agrees. */
export function confirmAction(request: ConfirmRequest): Promise<boolean> {
  if (!showConfirm) return Promise.resolve(window.confirm([request.title, request.description].filter(Boolean).join("\n\n")));
  return new Promise(answer => showConfirm!({ ...request, answer }));
}

export const confirmDiscard = (what = "your changes") => confirmAction({ title: "Discard unsaved changes?", description: `You have not saved ${what}. If you leave now, they will be lost.`, confirmLabel: "Discard changes", cancelLabel: "Keep editing", danger: true });

/** A short message in the corner, for results that have no place on the page. */
export const notify = (message: string, tone: Tone = "success") => showToast ? showToast(message, tone) : undefined;

/** Placed once per layout. Shows what confirmAction and notify ask for. */
export function AdminMessages() {
  const [request, setRequest] = useState<Pending | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  useEffect(() => {
    showConfirm = next => setRequest(current => { current?.answer(false); return next; });
    showToast = (message, tone) => setToast({ message, tone });
    return () => { showConfirm = null; showToast = null; };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const answer = (yes: boolean) => { request?.answer(yes); setRequest(null); };
  return <>
    {request && <AdminDialog role="alertdialog" size="sm" title={request.title} description={request.description} onClose={() => answer(false)} footer={<>
      <AdminButton onClick={() => answer(false)} autoFocus>{request.cancelLabel ?? "Cancel"}</AdminButton>
      <AdminButton variant={request.danger ? "danger-solid" : "primary"} onClick={() => answer(true)}>{request.confirmLabel ?? "Continue"}</AdminButton>
    </>} />}
    {toast && <AdminAlert tone={toast.tone} onDismiss={() => setToast(null)} className="admin-toast">{toast.message}</AdminAlert>}
  </>;
}

/* ---------- Unsaved changes ---------- */

export function AdminSaveBar({ saving, disabled = false, onSave, onDiscard, discardLabel = "Discard", saveLabel = "Save changes", status = "Unsaved changes", error, className }: {
  saving: boolean; disabled?: boolean; onSave: () => void; onDiscard?: () => void; discardLabel?: string; saveLabel?: string; status?: ReactNode; error?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("admin-savebar", className)}>
      <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {error ? <p role="alert" className="text-error">{error}</p> : <p className="font-medium">{status}</p>}
        <div className="flex gap-2 max-sm:*:flex-1">
          {onDiscard && <AdminButton onClick={onDiscard} disabled={saving}>{discardLabel}</AdminButton>}
          <AdminButton variant="primary" onClick={onSave} disabled={disabled} loading={saving}>{saving ? "Saving…" : saveLabel}</AdminButton>
        </div>
      </div>
    </div>
  );
}
