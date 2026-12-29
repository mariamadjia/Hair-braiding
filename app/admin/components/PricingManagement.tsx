"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Download, Plus } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminLoadError, AdminLoading, AdminMeter, AdminPage, AdminPageHeader, AdminRefresh, AdminSaveBar, AdminSearch, AdminStat, AdminTabs, confirmDiscard, notify } from "@/components/admin/AdminUI";
import { formatCents, formatWholeCents, humanize, plural } from "@/lib/admin-format";
import type { BookingCategory, BookingItem, CategoriesData } from "@/lib/booking-types";
import { formatServerTime } from "@/lib/server-time";

type Tab = "overview" | "matrix" | "deposits" | "history";
type Row = {
  category: BookingCategory;
  subcategory: NonNullable<BookingCategory["subcategories"]>[number];
  groupKey: string;
  item: BookingItem;
};
type Change = { id: number; createdAt: string; serviceName: string; action: string; summary: string; changedBy?: string; beforeValue?: string; afterValue?: string };

const PRICE_MATRIX_LENGTH_ORDER = ["shoulder", "arm pit", "bra strap", "mid back", "waist", "hip", "tailbone", "classic", "mid thigh"];
const MAX_PRICE = 10_000;

const normalizeLengthName = (name: string) => name
  .trim()
  .toLowerCase()
  .replace(/[-_]+/g, " ")
  .replace(/\barmpit\b/g, "arm pit")
  .replace(/\bmid thight\b/g, "mid thigh")
  .replace(/\s+/g, " ");

const comparePriceMatrixLengths = (left: string, right: string) => {
  const leftIndex = PRICE_MATRIX_LENGTH_ORDER.indexOf(normalizeLengthName(left));
  const rightIndex = PRICE_MATRIX_LENGTH_ORDER.indexOf(normalizeLengthName(right));
  if (leftIndex !== -1 && rightIndex !== -1) return leftIndex - rightIndex;
  if (leftIndex !== -1) return -1;
  if (rightIndex !== -1) return 1;
  return 0;
};

const comparePriceMatrixSizes = (left: Row, right: Row) => {
  const order = (left.item.displayOrder ?? Number.MAX_SAFE_INTEGER)
    - (right.item.displayOrder ?? Number.MAX_SAFE_INTEGER);
  return order || left.item.name.localeCompare(right.item.name);
};

const money = (value?: string) => {
  const amount = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(amount) ? formatWholeCents(amount * 100) : "—";
};

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "matrix", label: "Prices" },
  { value: "deposits", label: "Deposits" },
  { value: "history", label: "History" },
] as const;

const parsePrice = (value?: string) => {
  const normalized = String(value ?? "").trim().replaceAll("$", "").replaceAll(",", "");
  return /^-?\d+(?:\.\d{0,2})?$/.test(normalized) ? Number(normalized) : Number.NaN;
};
const hasValidPrice = (value?: string) => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return false;
  const amount = parsePrice(value);
  return Number.isFinite(amount) && amount > 0 && amount <= MAX_PRICE;
};
const hasValidAdjustment = (value?: string) => {
  const trimmed = String(value ?? "").trim();
  const amount = parsePrice(value);
  return trimmed !== "" && Number.isFinite(amount) && amount >= 0 && amount <= MAX_PRICE;
};

/** "$120 to $300", or one price when they are all the same. */
const priceRange = (items: BookingItem[]) => {
  const prices = items.flatMap(item => item.lengthOptions?.length ? item.lengthOptions.map(option => parsePrice(option.price)) : [parsePrice(item.price)]).filter(value => Number.isFinite(value) && value > 0);
  if (!prices.length) return "—";
  const low = money(String(Math.min(...prices))), high = money(String(Math.max(...prices)));
  return low === high ? low : `${low} to ${high}`;
};

const toggled = (set: Set<string>, key: string) => { const next = new Set(set); if (!next.delete(key)) next.add(key); return next; };

type PricingIssue = { category: BookingCategory; subcategory: NonNullable<BookingCategory["subcategories"]>[number]; item: BookingItem; option?: string };

export function PricingManagement({ token }: { token: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<CategoriesData | null>(null);
  const [drafts, setDrafts] = useState<Record<number, BookingItem>>({});
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Change[]>([]);
  const [defaultDepositCents, setDefaultDepositCents] = useState(5000);
  const [defaultDepositInput, setDefaultDepositInput] = useState("50.00");
  const [depositSettingsVersion, setDepositSettingsVersion] = useState(0);
  const [depositOverrides, setDepositOverrides] = useState<Record<number, number | null>>({});
  const [depositOverrideInputs, setDepositOverrideInputs] = useState<Record<number, string>>({});
  const initialDeposits = useRef<{ defaultDepositCents: number; overrides: Record<number, number | null> }>({ defaultDepositCents: 5000, overrides: {} });
  const [bulkAmount, setBulkAmount] = useState("");
  const [bulkMode, setBulkMode] = useState<"fixed" | "percent">("fixed");
  const [showBulk, setShowBulk] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [collapsedSubcategories, setCollapsedSubcategories] = useState<Set<string>>(new Set());
  const [depositQuery, setDepositQuery] = useState("");
  const [depositCategory, setDepositCategory] = useState("all");
  const [addLengthTarget, setAddLengthTarget] = useState<{ groupKey: string; subcategoryName: string } | null>(null);
  const [newLengthName, setNewLengthName] = useState("");
  const [newLengthPrices, setNewLengthPrices] = useState<Record<number, string>>({});
  const [newLengthKnotlessPrices, setNewLengthKnotlessPrices] = useState<Record<number, string>>({});

  const load = async () => {
    setLoading(true); setError("");
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [catalogResponse, depositResponse, historyResponse] = await Promise.all([
        fetch("/api/admin/categories", { headers, cache: "no-store" }),
        fetch("/api/admin/pricing/deposits", { headers, cache: "no-store" }),
        fetch("/api/admin/pricing/history", { headers, cache: "no-store" }),
      ]);
      const payload = await catalogResponse.json().catch(() => ({}));
      if (!catalogResponse.ok) throw new Error(payload.error || "The prices could not be loaded.");
      const depositPayload = await depositResponse.json().catch(() => ({}));
      if (!depositResponse.ok) throw new Error(depositPayload.error || "The deposits could not be loaded.");
      const historyPayload = await historyResponse.json().catch(() => ({}));
      if (!historyResponse.ok) throw new Error(historyPayload.error || "The price history could not be loaded.");
      setData(payload);
      setDefaultDepositCents(depositPayload.defaultDepositCents);
      setDefaultDepositInput((depositPayload.defaultDepositCents / 100).toFixed(2));
      setDepositSettingsVersion(depositPayload.version ?? 0);
      const nextOverrides = Object.fromEntries((depositPayload.overrides ?? []).map((entry: { serviceId: number; depositCents: number }) => [entry.serviceId, entry.depositCents]));
      setDepositOverrides(nextOverrides);
      setDepositOverrideInputs(Object.fromEntries(Object.entries(nextOverrides).map(([id, cents]) => [id, (Number(cents) / 100).toFixed(2)])));
      initialDeposits.current = { defaultDepositCents: depositPayload.defaultDepositCents, overrides: nextOverrides };
      setHistory(Array.isArray(historyPayload) ? historyPayload : []);
      setDrafts({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The prices could not be loaded.");
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [token]);

  const rows = useMemo<Row[]>(() => (data?.categories ?? []).flatMap(category => {
    // Older backend payloads included subcategory services again in category.items.
    // Exclude those duplicates so Pricing mirrors the Services hierarchy exactly.
    const nestedItemIds = new Set(
      (category.subcategories ?? []).flatMap(subcategory =>
        (subcategory.items ?? []).map(item => item.id).filter((id): id is number => id != null)
      )
    );
    const directItems = (category.items ?? []).filter(item => item.id == null || !nestedItemIds.has(item.id));
    const direct = directItems.length
      ? [{ id: category.id, name: category.name, slug: `${category.slug}-services`, items: directItems }]
      : [];
    return [...direct, ...(category.subcategories ?? [])].flatMap(subcategory =>
      (subcategory.items ?? []).map(item => ({
        category,
        subcategory,
        groupKey: `${category.slug}:${subcategory.slug}`,
        item: drafts[item.id ?? -1] ?? item,
      }))
    );
  }), [data, drafts]);

  const visibleRows = rows.filter(({ category, subcategory, item }) => {
    const haystack = `${category.name} ${subcategory.name} ${item.name} ${(item.lengthOptions ?? []).map(option => option.name).join(" ")}`.toLowerCase();
    return (categoryFilter === "all" || category.slug === categoryFilter) && haystack.includes(query.toLowerCase());
  });
  const dirtyIds = Object.keys(drafts).map(Number);
  const dirtyPriceCount = useMemo(() => Object.entries(drafts).reduce((total, [id, draft]) => {
    const original = (data?.categories ?? [])
      .flatMap(category => [
        ...(category.items?.length ? [{ items: category.items }] : []),
        ...(category.subcategories ?? []),
      ])
      .flatMap(subcategory => subcategory.items ?? [])
      .find(item => item.id === Number(id));

    if (!original) return total + 1;

    let changed = String(original.price ?? "") !== String(draft.price ?? "") ? 1 : 0;
    const originalOptions = new Map((original.lengthOptions ?? []).map(option => [option.name, String(option.price ?? "")]));
    const draftOptions = new Map((draft.lengthOptions ?? []).map(option => [option.name, String(option.price ?? "")]));
    const optionNames = new Set([...originalOptions.keys(), ...draftOptions.keys()]);
    optionNames.forEach(name => {
      if (originalOptions.get(name) !== draftOptions.get(name)) changed += 1;
    });

    const originalKnotless = new Map((original.lengthOptions ?? []).map(option => [option.name, String(option.knotlessPrice ?? "")]));
    const draftKnotless = new Map((draft.lengthOptions ?? []).map(option => [option.name, String(option.knotlessPrice ?? "")]));
    optionNames.forEach(name => {
      if (originalKnotless.get(name) !== draftKnotless.get(name)) changed += 1;
    });

    if (String(original.knotlessPriceAdjustment ?? "") !== String(draft.knotlessPriceAdjustment ?? "")) changed += 1;
    return total + changed;
  }, 0), [data, drafts]);
  const depositInputsDirty = defaultDepositInput !== (initialDeposits.current.defaultDepositCents / 100).toFixed(2)
    || rows.some(({ item }) => {
      if (!item.id || !(item.id in depositOverrideInputs)) return false;
      const initial = initialDeposits.current.overrides[item.id];
      return depositOverrideInputs[item.id] !== (initial == null ? "" : (initial / 100).toFixed(2));
    });
  const depositsDirty = defaultDepositCents !== initialDeposits.current.defaultDepositCents
    || rows.some(({ item }) => (depositOverrides[item.id!] ?? null) !== (initialDeposits.current.overrides[item.id!] ?? null));
  const hasUnsavedChanges = dirtyIds.length > 0 || depositsDirty || depositInputsDirty;

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    document.documentElement.dataset.pricingDirty = hasUnsavedChanges ? "true" : "false";
    return () => { delete document.documentElement.dataset.pricingDirty; };
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("pricingTab") as Tab | null;
    if (selected && ["overview", "matrix", "deposits", "history"].includes(selected)) setTab(selected);
  }, []);

  const discardDeposits = () => {
    setDefaultDepositCents(initialDeposits.current.defaultDepositCents);
    setDefaultDepositInput((initialDeposits.current.defaultDepositCents / 100).toFixed(2));
    setDepositOverrides(initialDeposits.current.overrides);
    setDepositOverrideInputs(Object.fromEntries(Object.entries(initialDeposits.current.overrides).map(([id, cents]) => [id, cents == null ? "" : (cents / 100).toFixed(2)])));
  };

  const selectTab = async (next: Tab) => {
    if (next === tab) return;
    if (hasUnsavedChanges && !(await confirmDiscard("your price changes"))) return;
    if (hasUnsavedChanges) {
      setDrafts({});
      discardDeposits();
    }
    setError("");
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("pricingTab", next);
    window.history.replaceState({}, "", url);
  };
  const depositRows = rows.filter(({ category, subcategory, item }) => {
    const matchesCategory = depositCategory === "all" || category.slug === depositCategory;
    const matchesSearch = `${item.name} ${subcategory.name}`.toLowerCase().includes(depositQuery.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });
  const pricingIssues = rows.flatMap<PricingIssue>(({ category, subcategory, item }) => {
    const issues: PricingIssue[] = [];
    if (item.lengthOptions?.length) {
      item.lengthOptions.forEach(option => {
        if (!hasValidPrice(option.price)) issues.push({ category, subcategory, item, option: option.name || "Unnamed length" });
      });
    } else if (!hasValidPrice(item.price)) {
      issues.push({ category, subcategory, item });
    }
    if (item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE") {
      (item.lengthOptions ?? []).forEach(option => {
        if (!hasValidPrice(option.knotlessPrice)) {
          issues.push({ category, subcategory, item, option: `Knotless ${option.name || "Unnamed length"}` });
        }
      });
    } else if (item.foundationChoicesEnabled && !hasValidAdjustment(item.knotlessPriceAdjustment)) {
      issues.push({ category, subcategory, item, option: "Knotless adjustment" });
    }
    return issues;
  });

  const updateItem = (id: number, recipe: (item: BookingItem) => BookingItem) => {
    const source = rows.find(row => row.item.id === id)?.item;
    if (source) setDrafts(previous => ({ ...previous, [id]: recipe(structuredClone(source)) }));
  };

  const save = async () => {
    if (!dirtyIds.length) return;
    setSaving(true); setError("");
    try {
      const changes = dirtyIds.map(id => {
        const item = drafts[id];
        return {
          serviceId: id,
          version: item.version ?? 0,
          basePriceCents: item.lengthOptions?.length ? undefined : Math.round(parsePrice(item.price) * 100),
          knotlessAdjustmentCents: item.foundationChoicesEnabled && item.knotlessPricingMode !== "SEPARATE"
            ? Math.round(parsePrice(item.knotlessPriceAdjustment) * 100) : undefined,
          lengths: (item.lengthOptions ?? []).map((option, displayOrder) => ({
            lengthOptionId: option.id,
            priceCents: Math.round(parsePrice(option.price) * 100),
            knotlessPriceCents: item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE"
              ? Math.round(parsePrice(option.knotlessPrice) * 100) : undefined,
            displayOrder,
          })),
        };
      });
      if (changes.some(change => ((!change.basePriceCents || change.basePriceCents > MAX_PRICE * 100) && !change.lengths.length)
        || change.lengths.some(length => !length.lengthOptionId || length.priceCents < 1
          || length.priceCents > MAX_PRICE * 100
          || (length.knotlessPriceCents != null && (length.knotlessPriceCents < 1 || length.knotlessPriceCents > MAX_PRICE * 100))))) {
        throw new Error(`Every price must be from $0.01 to $${MAX_PRICE.toLocaleString()}.`);
      }
      const response = await fetch("/api/admin/pricing/prices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ changes }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The prices could not be saved. Try again.");
      notify(`Prices saved for ${plural(dirtyIds.length, "size")}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The prices could not be saved. Try again.");
    } finally { setSaving(false); }
  };

  const applyBulkAdjustment = () => {
    setError("");
    const adjustment = Number(bulkAmount);
    if (!Number.isFinite(adjustment) || adjustment === 0) return setError("Enter an amount other than 0.");
    const targetRows = visibleRows;
    if (!targetRows.length) return setError("No sizes match your search.");
    const currentPrices = targetRows.flatMap(({ item }) => item.lengthOptions?.length
      ? item.lengthOptions.flatMap(option => [
          { service: item.name, option: option.name, value: parsePrice(option.price) },
          ...(item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE"
            ? [{ service: item.name, option: `Knotless ${option.name}`, value: parsePrice(option.knotlessPrice) }] : []),
        ])
      : [{ service: item.name, option: "Base price", value: parsePrice(item.price) }]);
    const invalidCurrent = currentPrices.find(price => !Number.isFinite(price.value) || price.value <= 0);
    if (invalidCurrent) {
      return setError(`${invalidCurrent.service} ${invalidCurrent.option} needs a price first.`);
    }
    const invalidResult = currentPrices.find(price => {
      const next = bulkMode === "percent" ? price.value * (1 + adjustment / 100) : price.value + adjustment;
      return !Number.isFinite(next) || next <= 0 || next > MAX_PRICE;
    });
    if (invalidResult) {
      return setError(`This would take ${invalidResult.service} ${invalidResult.option} below $0.01 or above $${MAX_PRICE.toLocaleString()}.`);
    }
    targetRows.forEach(({ item }) => updateItem(item.id!, draft => {
      const adjust = (value?: string) => {
        const current = parsePrice(value);
        const next = bulkMode === "percent" ? current * (1 + adjustment / 100) : current + adjustment;
        return (Math.round(next * 100) / 100).toFixed(2);
      };
      return draft.lengthOptions?.length
        ? { ...draft, lengthOptions: draft.lengthOptions.map(option => ({
            ...option,
            price: adjust(option.price),
            ...(draft.foundationChoicesEnabled && draft.knotlessPricingMode === "SEPARATE"
              ? { knotlessPrice: adjust(option.knotlessPrice) } : {}),
          })) }
        : { ...draft, price: adjust(draft.price) };
    }));
    setError("");
    notify(`Changed ${plural(targetRows.length, "size")}. Check the new prices, then save.`);
  };

  const addLengthColumn = (groupKey: string, subcategoryName = "this style") => {
    if (dirtyIds.length) {
      setError("Save or discard your price changes before adding a length.");
      return;
    }
    setError("");
    const targets = rows.filter(row => row.groupKey === groupKey && row.item.id);
    setNewLengthName("");
    setNewLengthPrices(Object.fromEntries(targets.map(row => [row.item.id!, ""])));
    setNewLengthKnotlessPrices(Object.fromEntries(targets
      .filter(row => row.item.foundationChoicesEnabled && row.item.knotlessPricingMode === "SEPARATE")
      .map(row => [row.item.id!, ""])));
    setAddLengthTarget({ groupKey, subcategoryName });
  };

  const submitAddLength = async () => {
    if (!addLengthTarget) return;
    const name = newLengthName.trim();
    if (!name) {
      setError("Enter a length name.");
      return;
    }
    const targetRows = rows.filter(row => row.groupKey === addLengthTarget.groupKey && row.item.id);
    if (!targetRows.length) {
      setError("This style has no sizes to update.");
      return;
    }
    const missingPrice = targetRows.find(row => !hasValidPrice(newLengthPrices[row.item.id!]));
    if (missingPrice) return setError(`Enter a price above $0 for ${missingPrice.item.name}.`);
    const missingKnotlessPrice = targetRows.find(row => row.item.foundationChoicesEnabled
      && row.item.knotlessPricingMode === "SEPARATE"
      && !hasValidPrice(newLengthKnotlessPrices[row.item.id!]));
    if (missingKnotlessPrice) return setError(`Enter a knotless price above $0 for ${missingKnotlessPrice.item.name}.`);
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/admin/pricing/lengths", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name,
          servicePrices: targetRows.map(row => ({
            serviceId: row.item.id,
            version: row.item.version ?? 0,
            priceCents: Math.round(parsePrice(newLengthPrices[row.item.id!]) * 100),
            knotlessPriceCents: row.item.foundationChoicesEnabled && row.item.knotlessPricingMode === "SEPARATE"
              ? Math.round(parsePrice(newLengthKnotlessPrices[row.item.id!]) * 100) : undefined,
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The length could not be added. Try again.");
      notify(`${name} added to ${plural(targetRows.length, "size")}.`);
      setAddLengthTarget(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The length could not be added. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const saveDeposits = async () => {
    setSaving(true); setError("");
    try {
      const parsedDefault = Number(defaultDepositInput);
      if (!Number.isFinite(parsedDefault) || parsedDefault < 0 || parsedDefault > 1000) {
        throw new Error("The default deposit must be from $0 to $1,000.");
      }
      const nextDefaultCents = Math.round(parsedDefault * 100);
      const nextOverrides = { ...depositOverrides };
      for (const { item } of rows) {
        if (!item.id || !(item.id in depositOverrideInputs)) continue;
        const raw = depositOverrideInputs[item.id].trim();
        if (!raw) {
          nextOverrides[item.id] = null;
          continue;
        }
        const amount = Number(raw);
        if (!Number.isFinite(amount) || amount < 0 || amount > 1000) {
          throw new Error(`${item.name} deposit must be from $0 to $1,000.`);
        }
        nextOverrides[item.id] = Math.round(amount * 100);
      }
      const changedOverrides = rows.flatMap(({ item }) => {
        if (!item.id || (nextOverrides[item.id] ?? null) === (initialDeposits.current.overrides[item.id] ?? null)) return [];
        return [{
          serviceId: item.id,
          version: item.version ?? 0,
          depositCents: nextOverrides[item.id] ?? null,
        }];
      });
      const response = await fetch("/api/admin/pricing/deposits", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          version: depositSettingsVersion,
          defaultDepositCents: nextDefaultCents,
          overrides: changedOverrides,
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "The deposits could not be saved. Nothing was changed.");
      }
      setDefaultDepositCents(nextDefaultCents);
      setDepositOverrides(nextOverrides);
      notify("Deposits saved. New bookings will use them.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The deposits could not be saved. Try again."); }
    finally { setSaving(false); }
  };

  const exportPriceList = () => {
    const lines = [["Category", "Style", "Size / Service", "Length", "Regular price", "Knotless price", "Knotless adjustment", "Deposit override"]];
    rows.forEach(({ category, subcategory, item }) => {
      const options = item.lengthOptions?.length ? item.lengthOptions : [{ name: "Base", price: item.price }];
      options.forEach(option => lines.push([
        category.name,
        subcategory.name,
        item.name,
        option.name || "Base",
        option.price || "",
        item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE" ? option.knotlessPrice || "" : "",
        item.foundationChoicesEnabled && item.knotlessPricingMode !== "SEPARATE" ? item.knotlessPriceAdjustment || "0" : "",
        depositOverrides[item.id!] == null ? "" : String(depositOverrides[item.id!]! / 100),
      ]));
    });
    const safeCell = (value: string) => /^[=+\-@]/.test(value.trim()) ? `'${value}` : value;
    const csv = lines.map(line => line.map(value => `"${safeCell(String(value)).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `braiding-prices-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <AdminLoading label="Loading prices…" />;
  if (!data) return <AdminPage><AdminPageHeader title="Pricing" /><AdminLoadError onRetry={() => void load()}>{error || "The prices could not be loaded."}</AdminLoadError></AdminPage>;

  const reload = async () => { if (!hasUnsavedChanges || await confirmDiscard("your price changes")) void load(); };
  const depositsChanged = depositsDirty || depositInputsDirty;
  const changedPrices = dirtyPriceCount || dirtyIds.length;
  const incompleteSizes = new Set(pricingIssues.map(issue => issue.item.id)).size;
  const completePercent = rows.length ? Math.round(((rows.length - incompleteSizes) / rows.length) * 100) : 0;
  const categoryOptions = <><option value="all">All categories</option>{data.categories.map(category => <option key={category.slug} value={category.slug}>{category.name}</option>)}</>;
  const priceInput = "admin-input !w-24 text-right tabular-nums";
  const selectAll = (event: React.FocusEvent<HTMLInputElement>) => event.currentTarget.select();

  return (
    <AdminPage>
      <AdminPageHeader title="Pricing" description="The prices and deposits customers see. Names, photos and order are changed in Services." actions={<><AdminButton onClick={exportPriceList}><Download />Export</AdminButton><AdminRefresh loading={loading} onClick={() => void reload()} /></>} />
      <AdminTabs label="Pricing" tabs={TABS} value={tab} onChange={next => void selectTab(next)} />
      {error && !addLengthTarget && !dirtyIds.length && !depositsChanged && <AdminAlert tone="error" onDismiss={() => setError("")}>{error}</AdminAlert>}

      {tab === "overview" && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <AdminStat label="Sizes with prices" value={rows.length - incompleteSizes} note={`of ${rows.length}`} />
          <AdminStat label="Single prices" value={rows.reduce((total, row) => total + (row.item.lengthOptions?.length || 1), 0)} note="counting every length" />
          <AdminStat label="Price range" value={priceRange(rows.map(row => row.item))} />
          <AdminStat label="Default deposit" value={formatCents(defaultDepositCents)} />
        </div>
        {incompleteSizes > 0 && <AdminCard className="admin-card-body"><AdminMeter label={`${plural(incompleteSizes, "size")} missing a price`} percent={completePercent} valueLabel={`${completePercent}% complete`} /></AdminCard>}
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <AdminCard>
            <AdminCardHeader title="By category" actions={<AdminButton size="sm" onClick={() => void selectTab("matrix")}>Edit prices</AdminButton>} />
            {!data.categories.length ? <AdminEmptyState title="No services yet" description="Add a category in Services first." /> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Category</th><th className="admin-num">Sizes</th><th className="admin-num">Prices</th></tr></thead><tbody>
              {data.categories.map(category => { const items = rows.filter(row => row.category.slug === category.slug).map(row => row.item); return <tr key={category.slug}><td className="font-medium">{category.name}</td><td className="admin-num">{items.length}</td><td className="admin-num whitespace-nowrap">{priceRange(items)}</td></tr>; })}
            </tbody></table></div>}
          </AdminCard>
          <AdminCard>
            <AdminCardHeader title="Recent changes" actions={history.length > 0 && <AdminButton size="sm" onClick={() => void selectTab("history")}>View all</AdminButton>} />
            {history.length ? <ul className="divide-y divide-line">{history.slice(0, 4).map(entry => <li key={entry.id} className="px-4 py-3 sm:px-5"><p className="font-medium">{entry.serviceName}</p><p className="text-soft">{entry.summary}</p><p className="admin-meta mt-0.5">{formatServerTime(entry.createdAt)}</p></li>)}</ul> : <AdminEmptyState title="No changes yet" description="Price changes will be listed here." />}
          </AdminCard>
        </div>
      </>}

      {tab === "matrix" && <>
        <div className="admin-toolbar">
          <AdminSearch label="Search styles, sizes and lengths" value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="Category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="admin-input">{categoryOptions}</select>
          <AdminButton aria-expanded={showBulk} onClick={() => setShowBulk(value => !value)}>Change many prices</AdminButton>
        </div>
        {showBulk && <AdminCard className="admin-card-body">
          <h2 className="admin-section-title">Change many prices</h2>
          <p className="text-soft">Changes the {plural(visibleRows.length, "size")} listed below. Use a minus sign to lower prices. Nothing is saved until you choose Save.</p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <AdminField label="Change by"><select value={bulkMode} onChange={event => setBulkMode(event.target.value as "fixed" | "percent")} className="admin-input"><option value="fixed">Dollars</option><option value="percent">Percent</option></select></AdminField>
            <AdminField label={bulkMode === "fixed" ? "Amount in dollars" : "Percent"} className="w-36"><input value={bulkAmount} inputMode="text" onChange={event => setBulkAmount(event.target.value)} className="admin-input" /></AdminField>
            <AdminButton onClick={applyBulkAdjustment} disabled={!bulkAmount.trim()}>Preview changes</AdminButton>
          </div>
        </AdminCard>}
        {!visibleRows.length && <AdminCard><AdminEmptyState title="No sizes found" description="Try a different search or category." action={(query || categoryFilter !== "all") && <AdminButton onClick={() => { setQuery(""); setCategoryFilter("all"); }}>Clear filters</AdminButton>} /></AdminCard>}

        {data.categories.filter(category => visibleRows.some(row => row.category.slug === category.slug)).map(category => {
          const categoryRows = visibleRows.filter(row => row.category.slug === category.slug);
          const categoryClosed = collapsedCategories.has(category.slug);
          return <section key={category.slug} className="space-y-3">
            <h2><button type="button" aria-expanded={!categoryClosed} onClick={() => setCollapsedCategories(previous => toggled(previous, category.slug))} className="flex min-h-9 items-center gap-2 text-left">
              {categoryClosed ? <ChevronRight className="size-4 text-faint" /> : <ChevronDown className="size-4 text-faint" />}<span className="admin-section-title">{category.name}</span><span className="text-soft">{plural(categoryRows.length, "size")}</span>
            </button></h2>
            {!categoryClosed && Array.from(new Map(categoryRows.map(row => [row.groupKey, row.subcategory])).values()).map(subcategory => {
              const subKey = `${category.slug}:${subcategory.slug}`;
              const subRows = categoryRows.filter(row => row.groupKey === subKey).sort(comparePriceMatrixSizes);
              const subClosed = collapsedSubcategories.has(subKey);
              const lengthNames = Array.from(new Set(subRows.flatMap(row => row.item.lengthOptions?.map(option => option.name || "") ?? []))).filter(Boolean).sort(comparePriceMatrixLengths);
              const hasFixed = subRows.some(row => !row.item.lengthOptions?.length);
              const columns = hasFixed ? ["Base price", ...lengthNames] : lengthNames;
              // Some sizes add one amount for knotless; others have a knotless price for each length, on a row of their own.
              const hasExtra = subRows.some(({ item }) => item.foundationChoicesEnabled && item.knotlessPricingMode !== "SEPARATE");
              return <AdminCard key={subcategory.slug} className="overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <button type="button" aria-expanded={!subClosed} onClick={() => setCollapsedSubcategories(previous => toggled(previous, subKey))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    {subClosed ? <ChevronRight className="size-4 shrink-0 text-faint" /> : <ChevronDown className="size-4 shrink-0 text-faint" />}
                    <span className="min-w-0"><span className="block font-medium">{subcategory.name}</span><span className="block text-soft">{plural(subRows.length, "size")} · {priceRange(subRows.map(row => row.item))}</span></span>
                  </button>
                  <AdminButton size="sm" onClick={() => addLengthColumn(subKey, subcategory.name)}><Plus />Add length</AdminButton>
                </div>
                {!subClosed && <div className="admin-table-wrap border-t border-line"><table className="admin-table admin-price-table w-full">
                  <thead><tr>
                    <th className="sticky left-0 z-10 min-w-32">Size</th>
                    {columns.map(column => <th key={column} className="admin-num">{column === "Base price" ? "Fixed price" : column}</th>)}
                    {hasExtra && <th className="admin-num">Extra for knotless</th>}
                  </tr></thead>
                  <tbody>{subRows.map(({ item }) => {
                    const separate = item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE" && Boolean(item.lengthOptions?.length);
                    const extra = item.foundationChoicesEnabled && item.knotlessPricingMode !== "SEPARATE";
                    const priceRow = (knotless: boolean) => <tr key={`${item.id}-${knotless}`} className={separate && !knotless ? "[&>td]:border-b-0" : undefined}>
                      <td data-size className="sticky left-0 z-10 max-w-48 bg-surface">{knotless ? <span className="text-soft">{item.name}, knotless</span> : <span className="block font-medium">{item.name}{separate && <span className="font-normal text-soft">, regular</span>}</span>}{!knotless && drafts[item.id!] && <AdminBadge tone="warning">Changed</AdminBadge>}</td>
                      {columns.map(column => {
                        const isBase = column === "Base price";
                        const option = isBase ? undefined : (item.lengthOptions ?? []).find(length => length.name === column);
                        const offered = isBase ? !knotless && !item.lengthOptions?.length : Boolean(option);
                        const value = isBase ? item.price : knotless ? option?.knotlessPrice : option?.price;
                        const columnLabel = isBase ? "Fixed price" : column;
                        return <td key={column} data-label={columnLabel} data-empty={!offered || undefined} className="admin-num">{!offered ? <span className="text-faint" title={`${item.name} is not offered in ${column}`}>—<span className="sr-only">Not offered</span></span> : <input
                          aria-label={`${item.name}, ${knotless ? "knotless " : ""}${isBase ? "fixed price" : column}, in dollars`}
                          aria-invalid={!hasValidPrice(value)}
                          inputMode="decimal"
                          value={value ?? ""}
                          onFocus={selectAll}
                          onChange={event => updateItem(item.id!, draft => isBase ? { ...draft, price: event.target.value } : {
                            ...draft,
                            lengthOptions: (draft.lengthOptions ?? []).map(length => length.name !== column ? length : knotless ? { ...length, knotlessPrice: event.target.value } : { ...length, price: event.target.value }),
                          })}
                          className={priceInput}
                        />}</td>;
                      })}
                      {hasExtra && <td data-label="Extra for knotless" data-empty={knotless || !extra || undefined} className="admin-num">{extra && !knotless ? <input
                        aria-label={`${item.name}, extra for knotless, in dollars`}
                        aria-invalid={!hasValidAdjustment(item.knotlessPriceAdjustment)}
                        inputMode="decimal"
                        value={item.knotlessPriceAdjustment ?? ""}
                        onFocus={selectAll}
                        onChange={event => updateItem(item.id!, draft => ({ ...draft, knotlessPriceAdjustment: event.target.value }))}
                        className={priceInput}
                      /> : <span className="text-faint">—</span>}</td>}
                    </tr>;
                    return [priceRow(false), separate && priceRow(true)];
                  })}</tbody>
                </table></div>}
              </AdminCard>;
            })}
          </section>;
        })}
      </>}

      {tab === "deposits" && <>
        <AdminCard className="admin-card-body">
          <AdminField label="Default deposit in dollars" required hint="Used for every size without its own deposit. Enter 0 for no deposit." className="max-w-xs">
            <input inputMode="decimal" className="admin-input" value={defaultDepositInput} onFocus={selectAll} onChange={event => setDefaultDepositInput(event.target.value)} onBlur={() => {
              const amount = Number(defaultDepositInput);
              if (Number.isFinite(amount) && amount >= 0 && amount <= 1000) {
                setDefaultDepositCents(Math.round(amount * 100));
                setDefaultDepositInput(amount.toFixed(2));
              } else {
                setDefaultDepositInput((defaultDepositCents / 100).toFixed(2));
                setError("The default deposit must be from $0 to $1,000.");
              }
            }} />
          </AdminField>
          <p className="mt-4 max-w-2xl text-soft">The deposit is held on the customer’s card when they request an appointment. It is charged when you approve and released when you deny. It is never more than the price of the appointment.</p>
        </AdminCard>
        <AdminCard>
          <AdminCardHeader title="Deposit for each size" description="Leave a box empty to use the default." />
          <div className="admin-toolbar p-4 sm:px-5">
            <AdminSearch label="Search sizes and styles" value={depositQuery} onChange={event => setDepositQuery(event.target.value)} />
            <select aria-label="Category" value={depositCategory} onChange={event => setDepositCategory(event.target.value)} className="admin-input">{categoryOptions}</select>
          </div>
          {!depositRows.length ? <AdminEmptyState title="No sizes found" description="Try a different search or category." /> : <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Size</th><th className="admin-num max-sm:hidden">Prices</th><th className="max-md:hidden">Uses</th><th className="admin-num">Deposit ($)</th></tr></thead>
            <tbody>{depositRows.map(({ subcategory, item }) => {
              const prices = (item.lengthOptions?.length ? item.lengthOptions.map(option => parsePrice(option.price)) : [parsePrice(item.price)]).filter(Number.isFinite);
              const override = depositOverrides[item.id!];
              const hasOverride = override != null;
              const limited = prices.length > 0 && (override ?? defaultDepositCents) > Math.round(Math.min(...prices) * 100);
              return <tr key={item.id}>
                <td><span className="block font-medium">{item.name}</span><span className="block text-soft">{subcategory.name}</span></td>
                <td className="admin-num whitespace-nowrap max-sm:hidden">{priceRange([item])}</td>
                <td className="max-md:hidden">{limited ? <AdminBadge tone="warning">Limited to the price</AdminBadge> : <span className={hasOverride ? undefined : "text-soft"}>{hasOverride ? "Its own deposit" : "Default"}</span>}</td>
                <td className="admin-num"><input aria-label={`${item.name} deposit in dollars`} inputMode="decimal" className={priceInput} value={depositOverrideInputs[item.id!] ?? (hasOverride ? (override / 100).toFixed(2) : "")} placeholder={(defaultDepositCents / 100).toFixed(2)} onFocus={selectAll} onChange={event => setDepositOverrideInputs(previous => ({ ...previous, [item.id!]: event.target.value }))} onBlur={() => {
                  const raw = depositOverrideInputs[item.id!] ?? "";
                  if (!raw.trim()) {
                    setDepositOverrides(previous => ({ ...previous, [item.id!]: null }));
                    return;
                  }
                  const amount = Number(raw);
                  if (Number.isFinite(amount) && amount >= 0 && amount <= 1000) {
                    setDepositOverrides(previous => ({ ...previous, [item.id!]: Math.round(amount * 100) }));
                    setDepositOverrideInputs(previous => ({ ...previous, [item.id!]: amount.toFixed(2) }));
                  } else {
                    setDepositOverrideInputs(previous => ({ ...previous, [item.id!]: hasOverride ? (override / 100).toFixed(2) : "" }));
                    setError(`${item.name} deposit must be from $0 to $1,000.`);
                  }
                }} /></td>
              </tr>;
            })}</tbody>
          </table></div>}
        </AdminCard>
      </>}

      {tab === "history" && <AdminCard>
        {history.length ? <ul className="divide-y divide-line">{history.map(entry => <li key={entry.id} className="grid gap-x-6 gap-y-0.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
          <p className="font-medium">{entry.serviceName}</p><p className="admin-meta sm:text-right">{formatServerTime(entry.createdAt)}</p>
          <p className="text-soft">{entry.summary}</p><p className="admin-meta sm:text-right">{humanize(entry.action)}{entry.changedBy && ` by ${entry.changedBy}`}</p>
        </li>)}</ul> : <AdminEmptyState title="No changes yet" description="Price changes will be listed here." />}
      </AdminCard>}

      {addLengthTarget && <AdminDialog title="Add a length" description={`To every size of ${addLengthTarget.subcategoryName}.`} busy={saving} onClose={() => { setAddLengthTarget(null); setError(""); }} onSubmit={event => { event.preventDefault(); void submitAddLength(); }} bodyClassName="space-y-5" footer={<>
        <AdminButton type="button" disabled={saving} onClick={() => { setAddLengthTarget(null); setError(""); }}>Cancel</AdminButton>
        <AdminButton type="submit" variant="primary" loading={saving}>Add length</AdminButton>
      </>}>
        {error && <AdminAlert tone="error">{error}</AdminAlert>}
        <AdminField label="Length name" required hint="For example, mid back."><input autoFocus required value={newLengthName} onChange={event => setNewLengthName(event.target.value)} className="admin-input" /></AdminField>
        <fieldset>
          <legend className="admin-label">Price for each size, in dollars<span className="admin-required" aria-hidden="true"> *</span></legend>
          <div className="divide-y divide-line rounded-md border border-line">{rows.filter(row => row.groupKey === addLengthTarget.groupKey && row.item.id).map(({ item }) => {
            const both = item.foundationChoicesEnabled && item.knotlessPricingMode === "SEPARATE";
            return <div key={item.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <span className="min-w-0 flex-1 font-medium">{item.name}</span>
              <label className="flex items-center justify-between gap-2 text-soft">{both ? "Regular" : <span className="sm:hidden">Price</span>}<input aria-label={`${item.name} price in dollars`} inputMode="decimal" value={newLengthPrices[item.id!] ?? ""} onFocus={selectAll} onChange={event => setNewLengthPrices(previous => ({ ...previous, [item.id!]: event.target.value }))} className={priceInput} /></label>
              {both && <label className="flex items-center justify-between gap-2 text-soft">Knotless<input aria-label={`${item.name} knotless price in dollars`} inputMode="decimal" value={newLengthKnotlessPrices[item.id!] ?? ""} onFocus={selectAll} onChange={event => setNewLengthKnotlessPrices(previous => ({ ...previous, [item.id!]: event.target.value }))} className={priceInput} /></label>}
            </div>;
          })}</div>
        </fieldset>
      </AdminDialog>}

      {dirtyIds.length > 0 && <AdminSaveBar className="admin-savebar-sticky" saving={saving} onSave={() => void save()} onDiscard={() => { setDrafts({}); setError(""); }} status={`${plural(changedPrices, "price")} changed`} error={!addLengthTarget && error} />}
      {depositsChanged && <AdminSaveBar className="admin-savebar-sticky" saving={saving} onSave={() => void saveDeposits()} onDiscard={() => { discardDeposits(); setError(""); }} status="Unsaved deposit changes" error={error} />}
    </AdminPage>
  );
}
