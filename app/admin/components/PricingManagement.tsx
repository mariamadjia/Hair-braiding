"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUpDown, ChevronDown, Download, History, Plus } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, AdminSaveBar, AdminSearch, AdminTabs, notify } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import type { CategoriesData } from "@/lib/booking-types";
import { itemName } from "@/lib/price-table";
import { loadPricing, savePricing, type DepositSettings } from "./pricing/api";
import { AddLengthDialog, HistoryDialog, MoneyInput, RaiseDialog, UsualDepositDialog } from "./pricing/dialogs";
import { findIssue, keepDrafts, lengthItems, NO_DRAFTS, priceOf, rangeOf, savedDeposit, savedPrice, setDeposit, setPrice, setUsual, styleCells, styleStatus, toGrid, toStyles, validDeposit, validPrice, type Drafts, type Style } from "./pricing/model";
import { createSend, errorText, STALE } from "./services/api";
import { centsText, toCents } from "./services/model";

type Window = "raise" | "history" | "usual" | "length";

export function PricingManagement({ token }: { token: string }) {
  const send = useMemo(() => createSend(token), [token]);
  const [data, setData] = useState<CategoriesData | null>(null);
  const [deposits, setDeposits] = useState<DepositSettings>({ defaultDepositCents: 5000, version: 0 });
  const [drafts, setDrafts] = useState<Drafts>(NO_DRAFTS);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [shown, setShown] = useState<Window | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [focus, setFocus] = useState("");

  const styles = useMemo(() => data ? toStyles(data) : [], [data]);
  const categories = useMemo(() => [...new Map(styles.map(style => [style.categorySlug, style.categoryName]))].map(([value, label]) => ({ value, label })), [styles]);

  /** Shows the latest prices. Anything typed and not saved yet stays. */
  const refresh = useCallback(async (kept?: Drafts) => {
    const latest = await loadPricing(send);
    const next = toStyles(latest.data);
    setData(latest.data);
    setDeposits(latest.deposits);
    setDrafts(current => keepDrafts(next, latest.deposits.defaultDepositCents, kept ?? current));
    return next;
  }, [send]);

  const load = useCallback(() => {
    setLoadError("");
    refresh().then(next => {
      setCategory(current => current || (next[0]?.categorySlug ?? ""));
      // Computers have room to start with a style open. Phones start with the short list.
      if (window.matchMedia("(min-width: 48rem)").matches) setOpenKey(current => current ?? next[0]?.key ?? null);
    }, cause => setLoadError(errorText(cause, "The prices could not be loaded.")));
  }, [refresh]);
  useEffect(load, [load]);

  const priceCount = Object.keys(drafts.prices).length;
  const depositCount = Object.keys(drafts.deposits).length + (drafts.usual === undefined ? 0 : 1);
  const dirty = priceCount + depositCount > 0;
  useEffect(() => {
    document.documentElement.dataset.pricingDirty = dirty ? "true" : "false";
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); delete document.documentElement.dataset.pricingDirty; };
  }, [dirty]);

  useEffect(() => {
    if (!focus) return;
    const field = document.getElementById(focus);
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
    setFocus("");
  }, [focus]);

  // Opening a style closes the one above it, which can move the new one out of sight.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const title = list.current?.querySelector<HTMLElement>("[aria-expanded=true]");
    const page = title?.closest("[data-main]");
    if (title && page && title.getBoundingClientRect().top < page.getBoundingClientRect().top) title.scrollIntoView({ block: "start" });
  }, [openKey]);

  if (!data) return loadError
    ? <AdminPage><AdminPageHeader title="Pricing" /><AdminLoadError onRetry={load}>{loadError}</AdminLoadError></AdminPage>
    : <AdminLoading label="Loading prices…" />;

  const search = query.trim().toLowerCase();
  const visible = styles.filter(style => search ? `${style.name} ${style.categoryName} ${style.items.map(item => item.name).join(" ")}`.toLowerCase().includes(search) : style.categorySlug === category);
  const open = visible.find(style => style.key === openKey);
  const usualCents = drafts.usual === undefined ? deposits.defaultDepositCents : toCents(drafts.usual);
  const change = (next: Drafts) => { setDrafts(next); setError(""); };

  const showCategory = (slug: string) => {
    setCategory(slug);
    setQuery("");
    setOpenKey(window.matchMedia("(min-width: 48rem)").matches ? styles.find(style => style.categorySlug === slug)?.key ?? null : null);
  };

  const save = async () => {
    const issue = findIssue(styles, drafts);
    if (issue) {
      setError(issue.message);
      if (issue.style) { setQuery(""); setCategory(issue.style.categorySlug); setOpenKey(issue.style.key); }
      return setFocus(issue.field);
    }
    setSaving(true); setError("");
    const result = await savePricing(send, styles, deposits, drafts);
    const left = !result.error ? NO_DRAFTS : result.pricesSaved ? { ...drafts, prices: {} } : drafts;
    if (!result.error || result.pricesSaved || result.error.status === STALE) {
      try { await refresh(left); } catch {
        // The old prices must not come back on screen as if nothing was saved.
        setDrafts(left); setData(null); setLoadError(`${result.error ? result.error.message : "Your changes were saved."} The latest prices could not be shown.`);
      }
    }
    if (result.error) setError(result.error.message);
    else notify(`Saved. ${priceCount ? "Customers now see the new prices." : "New bookings will use the new deposit."}`);
    setSaving(false);
  };

  const exportPrices = () => {
    const lines = [["Category", "Style", "Size", "Length", "Price", "Own deposit"], ...styles.flatMap(style => styleCells(style).map(cell => [
      style.categoryName, style.name, itemName(cell.item), cell.option ? cell.label : "", savedPrice(cell), cell.item.depositOverrideCents == null ? "" : centsText(cell.item.depositOverrideCents),
    ]))];
    const safeCell = (value: string) => /^[=+\-@]/.test(value.trim()) ? `'${value}` : value;
    const csv = lines.map(line => line.map(value => `"${safeCell(value).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `braiding-prices-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    URL.revokeObjectURL(url);
  };

  const status = [priceCount && `${plural(priceCount, "price")} changed`, depositCount && (priceCount ? plural(depositCount, "deposit") : `${plural(depositCount, "deposit")} changed`)].filter(Boolean).join(", ");

  return (
    <AdminPage>
      <AdminPageHeader title="Pricing" description="What customers pay. Names, photos and sizes are changed in Services." actions={<>
        <AdminButton onClick={() => setShown("raise")} disabled={!styles.length}><ArrowUpDown /><span>Raise or lower<span className="max-sm:hidden"> prices</span></span></AdminButton>
        <AdminButton onClick={() => setShown("history")} aria-label="History"><History /><span className="max-sm:hidden">History</span></AdminButton>
        <AdminButton onClick={exportPrices} aria-label="Export"><Download /><span className="max-sm:hidden">Export</span></AdminButton>
      </>} />
      <div>
        <AdminSearch label="Search a style" value={query} onChange={event => setQuery(event.target.value)} className="sm:max-w-sm" />
        <AdminTabs label="Category" tabs={categories} value={search ? "" : category} onChange={showCategory} className="mt-2" />
      </div>
      {error && !dirty && <AdminAlert tone="error" onDismiss={() => setError("")}>{error}</AdminAlert>}
      {!visible.length && <AdminCard>{styles.length ? <AdminEmptyState title="No styles found" description="Try a different name." action={<AdminButton onClick={() => setQuery("")}>Clear search</AdminButton>} /> : <AdminEmptyState title="No prices yet" description="Add a style and its sizes in Services first." />}</AdminCard>}

      <div ref={list} className="space-y-2.5">{visible.map(style => {
        const isOpen = style.key === openKey;
        const { missing, changed } = styleStatus(style, drafts);
        const range = rangeOf(styleCells(style).map(cell => priceOf(cell, drafts)));
        return <AdminCard key={style.key} className="overflow-hidden">
          <h2><button type="button" aria-expanded={isOpen} onClick={() => setOpenKey(isOpen ? null : style.key)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-subtle sm:px-5">
            <span className="min-w-0 flex-1 font-medium">{style.name}{search && <span className="block font-normal text-soft">{style.categoryName}</span>}</span>
            {missing ? <AdminBadge tone="error">Missing price</AdminBadge> : changed && <AdminBadge tone="warning">Changed</AdminBadge>}
            {range && <span className={`shrink-0 text-soft tabular-nums ${missing || changed ? "max-sm:hidden" : ""}`}>{range}</span>}
            <ChevronDown className={`size-4 shrink-0 text-faint transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button></h2>
          {isOpen && <StylePrices style={style} drafts={drafts} reveal={focus} disabled={saving} usual={Number.isNaN(usualCents) ? "" : centsText(usualCents)} onChange={change} onUsual={() => setShown("usual")} onAddLength={() => setShown("length")} />}
        </AdminCard>;
      })}</div>

      {shown === "raise" && <RaiseDialog styles={styles} style={open} category={{ slug: open?.categorySlug ?? category, name: open?.categoryName ?? categories.find(entry => entry.value === category)?.label ?? "" }} drafts={drafts} onClose={() => setShown(null)} onUse={(next, count) => { change(next); setShown(null); notify(`${plural(count, "new price")} filled in. Check them, then save.`); }} />}
      {shown === "history" && <HistoryDialog styles={styles} send={send} onClose={() => setShown(null)} />}
      {shown === "usual" && <UsualDepositDialog cents={usualCents} onClose={() => setShown(null)} onDone={value => { change(setUsual(drafts, deposits.defaultDepositCents, value)); setShown(null); }} />}
      {shown === "length" && open && <AddLengthDialog style={open} send={send} onClose={() => setShown(null)} onAdded={async () => { setShown(null); try { await refresh(); } catch { setData(null); setLoadError("The length was added, but the latest prices could not be shown."); } }} />}

      {dirty && <AdminSaveBar className="admin-savebar-sticky" saving={saving} onSave={() => void save()} onDiscard={() => change(NO_DRAFTS)} discardLabel="Undo" saveLabel="Save" status={status} error={error} />}
    </AdminPage>
  );
}

function StylePrices({ style, drafts, reveal, usual, disabled, onChange, onUsual, onAddLength }: { style: Style; drafts: Drafts; /** The field to show, which on phones can be under another size. */ reveal: string; usual: string; disabled: boolean; onChange: (drafts: Drafts) => void; onUsual: () => void; onAddLength: () => void }) {
  const [column, setColumn] = useState(0);
  const { heading, columns, rows } = useMemo(() => toGrid(style), [style]);
  const wanted = reveal ? rows.map(row => row.cells.findIndex(cell => cell && `price-${cell.key}` === reveal)).find(index => index >= 0) : undefined;
  if (wanted !== undefined && wanted !== column) setColumn(wanted);
  const picked = Math.min(column, columns.length - 1);
  const saved = savedDeposit(style);
  const deposit = drafts.deposits[style.key] ?? (saved === "mixed" ? "" : saved);
  const mixed = saved === "mixed" && !(style.key in drafts.deposits);
  const wrongDeposit = Boolean(deposit.trim()) && !validDeposit(deposit);
  const prices = styleCells(style).map(cell => priceOf(cell, drafts)).filter(validPrice).map(toCents);
  const limited = !mixed && prices.length > 0 && toCents(deposit.trim() || usual) > Math.min(...prices);

  // Enter and the arrow keys go up and down a column, like in a spreadsheet.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" || event.key === "Enter" ? 1 : 0;
    const place = (event.target as HTMLElement).closest<HTMLElement>("[data-place]")?.dataset.place;
    if (!step || !place) return;
    event.preventDefault();
    const [row, at] = place.split(",").map(Number);
    for (let next = row + step; next >= 0 && next < rows.length; next += step) {
      const field = event.currentTarget.querySelector<HTMLInputElement>(`[data-place="${next},${at}"] input`);
      if (field) return field.focus();
    }
  };

  return (
    <div className="border-t border-line">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <label htmlFor="style-deposit" className="font-medium">Deposit</label>
          <p className="text-soft">{mixed ? "The sizes have different deposits now. Type one amount to use it for all of them." : <>The same for every size. Leave it empty for your usual ${usual}.</>} <button type="button" onClick={onUsual} className="underline underline-offset-2">Change the usual deposit</button></p>
          {wrongDeposit ? <p className="admin-field-error">Enter an amount from $0 to $1,000.</p> : limited && <p className="admin-helper">Some prices are lower than this. Customers never pay a deposit above the price.</p>}
        </div>
        <MoneyInput id="style-deposit" disabled={disabled} aria-invalid={wrongDeposit} placeholder={mixed ? "" : usual} value={deposit} onChange={event => onChange(setDeposit(drafts, style, event.target.value))} />
      </div>

      {columns.length > 1 && <div role="group" aria-label="Which prices" className="admin-price-picks">{columns.map((name, index) => <button key={name} type="button" aria-pressed={index === picked} onClick={() => setColumn(index)} className="admin-button admin-button-secondary">{name}</button>)}</div>}
      <div className="admin-price-scroll">
        <table className="admin-price-grid" onKeyDown={onKeyDown}>
          <thead><tr><th scope="col">{heading || <span className="sr-only">Name</span>}</th>{columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{rows.map((row, at) => <tr key={`${row.label}-${at}`}>
            <th scope="row">{row.label}</th>
            {row.cells.map((cell, index) => {
              if (!cell) return <td key={index} data-off={index !== picked || undefined}><span className="admin-price-none" aria-hidden="true">–</span><span className="sr-only">Not offered</span></td>;
              const value = priceOf(cell, drafts), valid = validPrice(value), changed = cell.key in drafts.prices;
              const note = !valid ? value.trim() ? "Check this price" : "Needs a price" : changed ? <>was <s>{validPrice(savedPrice(cell)) ? `$${savedPrice(cell)}` : "empty"}</s></> : null;
              return <td key={index} data-place={`${at},${index}`} data-off={index !== picked || undefined} data-changed={(changed && valid) || undefined}>
                <MoneyInput id={`price-${cell.key}`} disabled={disabled} aria-label={`${columns.length > 1 ? `${row.label}, ${columns[index]}` : row.label}, in dollars`} aria-invalid={!valid} aria-describedby={note ? `note-${cell.key}` : undefined} value={value} onChange={event => onChange(setPrice(drafts, cell, event.target.value))} />
                {note && <span id={`note-${cell.key}`} className="admin-price-note" data-bad={!valid || undefined}>{note}</span>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      {lengthItems(style).length > 0 && <div className="border-t border-line px-4 py-3 sm:px-5"><AdminButton size="sm" disabled={disabled} onClick={onAddLength}><Plus />Add length</AdminButton></div>}
    </div>
  );
}
