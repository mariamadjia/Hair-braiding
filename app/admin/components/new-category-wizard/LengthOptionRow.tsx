import { GripVertical, Trash2 } from "lucide-react";
import { AdminIconButton } from "@/components/admin/AdminUI";
import type { LengthEntry, SizeEntry } from "./model";
import type { NewCategoryWizardController } from "./useNewCategoryWizard";

interface Props {
  subUid: string;
  size: SizeEntry;
  length: LengthEntry;
  index: number;
  controller: NewCategoryWizardController;
}

export function LengthOptionRow({ subUid, size, length, index, controller }: Props) {
  const touched = size.touchedLengths.has(length.uid);
  const {
    updateLengthOption,
    deleteLengthOption,
    startLengthDrag,
    endLengthDrag,
    reorderLengthOptions,
  } = controller;

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={() => reorderLengthOptions(subUid, size.uid, length.uid)}
      className="grid grid-cols-[auto_minmax(0,1fr)_6rem_auto] items-center gap-2 md:grid-cols-[auto_minmax(0,1fr)_7rem_minmax(0,1.3fr)_auto]"
    >
      <span draggable onDragStart={() => startLengthDrag(subUid, size.uid, length.uid)} onDragEnd={endLengthDrag} role="img" aria-label={`Drag length ${index + 1} to reorder`} className="cursor-grab text-faint active:cursor-grabbing"><GripVertical className="size-4" aria-hidden /></span>
      <input value={length.name ?? ""} onChange={(event) => updateLengthOption(subUid, size.uid, length.uid, "name", event.target.value)} aria-label={`${size.name} length ${index + 1}`} aria-invalid={touched && !(length.name ?? "").trim()} className="admin-input" />
      <input value={(length.price ?? "").replace(/^\$/, "")} onChange={(event) => updateLengthOption(subUid, size.uid, length.uid, "price", event.target.value)} aria-label={`${size.name} price ${index + 1} in dollars`} aria-invalid={touched && !(length.price ?? "").trim()} inputMode="decimal" className="admin-input" />
      <input value={length.notes ?? ""} onChange={(event) => updateLengthOption(subUid, size.uid, length.uid, "notes", event.target.value)} aria-label={`${size.name} notes ${index + 1}`} className="admin-input max-md:order-last max-md:col-span-2 max-md:col-start-2" placeholder="Note" />
      <AdminIconButton label={`Remove length ${index + 1}`} ghost danger disabled={size.lengths.length === 1} onClick={() => deleteLengthOption(subUid, size.uid, length.uid)}><Trash2 /></AdminIconButton>
    </div>
  );
}
