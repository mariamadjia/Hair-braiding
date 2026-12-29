"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { AdminAlert, AdminButton, AdminDetails, AdminDialog, AdminField, AdminSums, AdminSwitch, RequiredNote } from "@/components/admin/AdminUI";
import { formatCents as money, formatSalonDateTime, humanize, plural } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import ManageAvailabilityPicker, { ManageSlot } from "./ManageAvailabilityPicker";

type Length = { id: number; name: string; price: string };
type Service = { id: number; name: string; pricingMode: "FIXED" | "BY_LENGTH"; price: string; lengthOptions?: Length[]; hairTextures?: string[]; foundationChoicesEnabled?: boolean };
type Subcategory = { id: number; name: string; items: Service[] };
type Category = { id: number; name: string; items?: Service[]; subcategories?: Subcategory[] };
type AddOn = { id: number; name: string; priceCents: number; pricingMode: string; confirmationRequired: boolean };
type Quote = { quoteToken: string; servicePriceCents: number; depositCents: number; remainingBalanceCents: number; addOns: AddOn[] };


export default function OwnerAppointmentModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> | void }) {
  const [step, setStep] = useState(1);
  const [details, setDetails] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "", notes: "" });
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | "direct" | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [lengthOptionId, setLengthOptionId] = useState<number | null>(null);
  const [foundation, setFoundation] = useState("");
  const [texture, setTexture] = useState("");
  const [availableAddOns, setAvailableAddOns] = useState<AddOn[]>([]);
  const [addOnIds, setAddOnIds] = useState<number[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [appointmentDateTime, setAppointmentDateTime] = useState("");
  const [depositRequired, setDepositRequired] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = categories.find(item => item.id === categoryId);
  const styleChoices = useMemo(() => [
    ...((selectedCategory?.items?.length || 0) > 0 ? [{ id: "direct" as const, name: "Services", items: selectedCategory?.items || [] }] : []),
    ...(selectedCategory?.subcategories || [])
  ], [selectedCategory]);
  const selectedSubcategory = styleChoices.find(item => item.id === subcategoryId);
  const services = selectedSubcategory?.items || [];
  const selectedService = services.find(item => item.id === serviceId);
  const selectedLength = selectedService?.lengthOptions?.find(item => item.id === lengthOptionId);
  const selectedStyleName = subcategoryId === "direct" ? null : selectedSubcategory?.name;
  const headers = () => { const token = getAuthToken(); return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }; };
  const read = async (response: Response) => { const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || body.message || "That did not work. Try again."); return body; };

  useEffect(() => {
    void fetch(`${API_BASE_URL}/api/booking`, { cache: "no-store" }).then(read).then(setCategories)
      .catch(reason => setError(reason instanceof Error ? reason.message : "Services could not be loaded. Try again."));
  }, []);

  useEffect(() => {
    setAvailableAddOns([]); setAddOnIds([]);
    if (!serviceId || (selectedService?.pricingMode === "BY_LENGTH" && !lengthOptionId)) return;
    void fetch(`${API_BASE_URL}/api/services/${serviceId}/add-ons${lengthOptionId ? `?lengthOptionId=${lengthOptionId}` : ""}`)
      .then(read).then(setAvailableAddOns).catch(() => setAvailableAddOns([]));
  }, [serviceId, lengthOptionId, selectedService?.pricingMode]);

  useEffect(() => {
    setQuote(null);
    if (!serviceId || (selectedService?.pricingMode === "BY_LENGTH" && !lengthOptionId) || (selectedService?.foundationChoicesEnabled && !foundation)) return;
    const controller = new AbortController();
    void fetch(`${API_BASE_URL}/api/booking/quote`, { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ serviceId, lengthOptionId, foundation: foundation || null, addOnIds }) })
      .then(read).then(value => { setQuote(value); if (value.depositCents === 0) setDepositRequired(false); }).catch(reason => { if (reason?.name !== "AbortError") setError(reason instanceof Error ? reason.message : "The price could not be worked out. Try again."); });
    return () => controller.abort();
  }, [serviceId, lengthOptionId, foundation, addOnIds, selectedService?.foundationChoicesEnabled, selectedService?.pricingMode]);

  const detailsValid = details.firstName.trim() && details.lastName.trim()
    && (!details.email.trim() || details.email.includes("@")) && details.phoneNumber.trim();
  const serviceValid = Boolean(selectedService && quote);
  const resetServiceOptions = () => { setServiceId(null); setLengthOptionId(null); setFoundation(""); setTexture(""); setAddOnIds([]); };
  const chooseCategory = (category: Category) => {
    setCategoryId(category.id); setSubcategoryId(null); resetServiceOptions();
    if (!(category.subcategories?.length) && category.items?.length) setSubcategoryId("direct");
  };
  const chooseStyle = (style: Subcategory) => { setSubcategoryId(style.id); resetServiceOptions(); };
  const chooseService = (service: Service, direct = false) => {
    if (direct) setSubcategoryId("direct");
    setServiceId(service.id); setLengthOptionId(null); setFoundation(""); setTexture(""); setAddOnIds([]);
  };

  const selectSlot = async (slot: ManageSlot) => { setAppointmentDateTime(slot.startTime); setStep(4); };
  const submit = async () => {
    if (!quote || !selectedService || !appointmentDateTime) return;
    setLoading(true); setError(null);
    try {
      await read(await fetch(`${API_BASE_URL}/api/admin/appointments`, { method: "POST", headers: headers(), credentials: "include", body: JSON.stringify({
        ...details, quoteToken: quote.quoteToken, serviceId: selectedService.id,
        lengthOptionId, selectedLength: selectedLength?.name || null, selectedFoundation: foundation || null,
        selectedTexture: texture || null, appointmentDateTime, depositRequired: depositRequired && quote.depositCents > 0
      }) }));
      await onCreated(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The appointment could not be created. Try again."); }
    finally { setLoading(false); }
  };

  const restart = () => { setCategoryId(null); setSubcategoryId(null); resetServiceOptions(); };
  const chosen = [selectedCategory?.name, selectedStyleName, selectedService?.name, selectedLength?.name].filter(Boolean).join(" · ");
  const field = (key: keyof typeof details) => ({ value: details[key], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDetails(value => ({ ...value, [key]: event.target.value })), autoComplete: "off", className: "admin-input" });
  const priceNote = (service: Service) => service.pricingMode === "FIXED" ? service.price : plural(service.lengthOptions?.length || 0, "length");
  const choices = (label: string, items: { key: number | string; name: string; note: string; choose: () => void }[]) => <section>
    <h3 className="admin-subtitle mb-2">{label}</h3>
    <div className="grid gap-2 sm:grid-cols-2">{items.map(item => <button key={item.key} type="button" className="admin-choice" onClick={item.choose}><span className="min-w-0"><span className="block font-medium">{item.name}</span><span className="block text-soft">{item.note}</span></span><ChevronRight className="size-4 text-faint"/></button>)}</div>
  </section>;
  const steps = ["Customer", "Service", "Date and time", "Deposit"];

  return <AdminDialog size="lg" title="New appointment" description={`Step ${step} of 4: ${steps[step - 1].toLowerCase()}`} busy={loading} onClose={onClose} bodyClassName="space-y-5" footer={<>
    {step > 1 && <AdminButton type="button" disabled={loading} onClick={() => setStep(step - 1)} className="sm:mr-auto">Back</AdminButton>}
    {step === 1 && <><AdminButton type="button" onClick={onClose}>Cancel</AdminButton><AdminButton type="button" variant="primary" disabled={!detailsValid} onClick={() => setStep(2)}>Next: service</AdminButton></>}
    {step === 2 && <AdminButton type="button" variant="primary" disabled={!serviceValid} onClick={() => setStep(3)}>Next: date and time</AdminButton>}
    {step === 4 && <AdminButton type="button" variant="primary" loading={loading} onClick={() => void submit()}>{depositRequired ? "Create and send payment link" : "Create and send confirmation"}</AdminButton>}
  </>}>
    <ol aria-hidden="true" className="grid grid-cols-4 gap-2">{steps.map((label, index) => <li key={label} className={cn("border-t-2 pt-1.5 text-xs", step > index ? "border-strong" : "border-line", step === index + 1 ? "font-medium" : "text-faint")}>{label}</li>)}</ol>
    {error && <AdminAlert tone="error" onDismiss={() => setError(null)}>{error}</AdminAlert>}

    {step === 1 && <div className="grid gap-4 sm:grid-cols-2">
      <AdminField label="First name" required><input required {...field("firstName")}/></AdminField>
      <AdminField label="Last name" required><input required {...field("lastName")}/></AdminField>
      <AdminField label="Phone number" required><input required type="tel" {...field("phoneNumber")}/></AdminField>
      <AdminField label="Email" optional><input type="email" {...field("email")}/></AdminField>
      <AdminField label="Notes" optional className="sm:col-span-2"><textarea maxLength={1000} rows={3} {...field("notes")}/></AdminField>
      <div className="sm:col-span-2"><p className="text-soft">Confirmations and payment links go to the phone and email you enter.</p><RequiredNote/></div>
    </div>}

    {step === 2 && <>
      {selectedCategory && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-subtle px-3 py-2">
        <span className="font-medium">{[selectedCategory.name, selectedStyleName, selectedService?.name].filter(Boolean).join(" · ")}</span>
        <span className="flex gap-3">{selectedService && <button type="button" className="admin-link" onClick={resetServiceOptions}>Change service</button>}<button type="button" className="admin-link" onClick={restart}>Start over</button></span>
      </div>}
      {!selectedCategory && choices("Choose a category", categories.map(category => ({ key: category.id, name: category.name, note: plural((category.subcategories?.length || 0) + (category.items?.length ? 1 : 0), "option"), choose: () => chooseCategory(category) })))}
      {selectedCategory && !selectedSubcategory && !selectedService && <>
        {(selectedCategory.subcategories?.length || 0) > 0 && choices("Choose a style", selectedCategory.subcategories!.map(style => ({ key: style.id, name: style.name, note: plural(style.items.length, "service"), choose: () => chooseStyle(style) })))}
        {(selectedCategory.items?.length || 0) > 0 && choices("Other services", selectedCategory.items!.map(service => ({ key: service.id, name: service.name, note: priceNote(service), choose: () => chooseService(service, true) })))}
      </>}
      {selectedSubcategory && !selectedService && choices("Choose a size or service", services.map(service => ({ key: service.id, name: service.name, note: priceNote(service), choose: () => chooseService(service) })))}
      {selectedService && <>
        {selectedService.lengthOptions?.length ? <fieldset><legend className="admin-label">Length</legend><div className="grid gap-2 sm:grid-cols-3">{selectedService.lengthOptions.map(option => <button key={option.id} type="button" aria-pressed={lengthOptionId === option.id} onClick={() => setLengthOptionId(option.id)} className="admin-choice"><span>{option.name}</span>{lengthOptionId === option.id && <Check className="size-4"/>}</button>)}</div></fieldset> : null}
        {selectedService.foundationChoicesEnabled && <fieldset><legend className="admin-label">Foundation</legend><div className="grid grid-cols-2 gap-2">{["REGULAR", "KNOTLESS"].map(value => <button type="button" key={value} aria-pressed={foundation === value} onClick={() => setFoundation(value)} className="admin-choice"><span>{humanize(value)}</span>{foundation === value && <Check className="size-4"/>}</button>)}</div></fieldset>}
        {selectedService.hairTextures?.length ? <AdminField label="Hair texture" optional><select value={texture} onChange={event => setTexture(event.target.value)} className="admin-input"><option value="">Choose a texture</option>{selectedService.hairTextures.map(value => <option key={value}>{value}</option>)}</select></AdminField> : null}
        {availableAddOns.length > 0 && <fieldset><legend className="admin-label">Add-ons <span className="admin-optional">(optional)</span></legend><div className="grid gap-2 sm:grid-cols-2">{availableAddOns.map(addOn => <label key={addOn.id} className="admin-choice cursor-pointer"><span><span className="block">{addOn.name}</span><span className="block text-soft">{addOn.pricingMode === "STARTING_AT" ? "From " : "+"}{money(addOn.priceCents)}</span></span><input type="checkbox" checked={addOnIds.includes(addOn.id)} onChange={event => setAddOnIds(ids => event.target.checked ? [...ids, addOn.id] : ids.filter(id => id !== addOn.id))}/></label>)}</div></fieldset>}
        {quote && <AdminSums className="rounded-md bg-subtle p-4" rows={[["Service price", money(quote.servicePriceCents)], ["Deposit", money(quote.depositCents)]]}/>}
      </>}
    </>}

    {step === 3 && selectedService && <ManageAvailabilityPicker compact serviceId={selectedService.id} lengthOptionId={lengthOptionId || undefined} busy={false} confirmLabel="Use this time" onClose={() => setStep(2)} onConfirm={selectSlot}/>}

    {step === 4 && quote && <div className="space-y-5">
      <AdminDetails items={[["Customer", `${details.firstName} ${details.lastName}`], ["Date and time", formatSalonDateTime(appointmentDateTime)], ["Service", chosen]]}/>
      <div className="flex items-center justify-between gap-4 border-t border-line pt-5"><div><h3 className="admin-subtitle">Ask for a deposit</h3><p className="text-soft">Uses the deposit set for this service.</p></div><AdminSwitch label="Ask for a deposit" checked={depositRequired} onChange={setDepositRequired}/></div>
      <AdminSums className="rounded-md bg-subtle p-4" rows={[["Service price", money(quote.servicePriceCents)], ["Deposit", depositRequired ? money(quote.depositCents) : "None"]]} total={["Due at the visit", money(depositRequired ? quote.remainingBalanceCents : quote.servicePriceCents)]}/>
      <p className="text-soft">{depositRequired ? "The customer gets a payment link by email and text. The appointment is confirmed once they pay." : "The appointment is confirmed right away. The customer gets a confirmation by email and text."}</p>
    </div>}
  </AdminDialog>;
}
