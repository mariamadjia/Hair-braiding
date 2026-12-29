"use client";

import type { LengthOption } from "@/lib/booking-types";
import { Plus, Trash2 } from "lucide-react";
import { AdminButton, AdminIconButton } from "@/components/admin/AdminUI";
import { emptyLengthOption } from "../utils";

export function LengthOptionsEditor({
    options,
    onChange,
    priceField = "price",
    title = "Length prices",
    editStructure = true,
}: {
    options: LengthOption[];
    onChange: (opts: LengthOption[]) => void;
    priceField?: "price" | "knotlessPrice";
    title?: string;
    editStructure?: boolean;
}) {
    const update = (i: number, field: keyof LengthOption, val: string) =>
        onChange(options.map((o, idx) => (idx === i ? { ...o, [field]: val } : o)));

    const missing = (value?: string) => !(value ?? "").replace(/^\$+/, "").trim();
    return (
        <div>
            <h4 className="admin-label">{title}</h4>
            {options.length > 0 && <div className="space-y-2">
                <div aria-hidden="true" className="admin-meta flex gap-2"><span className="flex-1">Length</span><span className="w-28 sm:w-36">Price in dollars</span>{editStructure && <span className="w-10" />}</div>
                {options.map((opt, i) => (
                    <div key={opt.id ?? `new-${i}`} className="flex items-center gap-2">
                        {editStructure ? <input aria-label={`Length ${i + 1} name`} className="admin-input min-w-0 flex-1" value={opt.name ?? ""} onChange={(e) => update(i, "name", e.target.value)} /> : <span className="min-w-0 flex-1 truncate">{opt.name}</span>}
                        <input aria-label={`${opt.name || `Length ${i + 1}`}, ${priceField === "price" ? "regular" : "knotless"} price in dollars`} aria-invalid={missing(opt[priceField])} inputMode="decimal" className="admin-input !w-28 sm:!w-36" value={(opt[priceField] ?? "").replace(/^\$+/, "")} onChange={(e) => update(i, priceField, e.target.value.replace(/^\$+/, ""))} />
                        {editStructure && <AdminIconButton label={`Remove ${opt.name || `length ${i + 1}`}`} ghost danger onClick={() => onChange(options.filter((_, idx) => idx !== i))}><Trash2 /></AdminIconButton>}
                    </div>
                ))}
            </div>}
            {editStructure && <AdminButton type="button" className="mt-3" onClick={() => onChange([...options, emptyLengthOption()])}><Plus />Add length</AdminButton>}
        </div>
    );
}
