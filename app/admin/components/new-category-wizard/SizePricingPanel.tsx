import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { AdminAddPhoto, AdminBadge, AdminButton, AdminField, AdminIconButton, AdminPhoto } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import { isSizeComplete, type SizeEntry, type SubEntry } from "./model";
import type { NewCategoryWizardController } from "./useNewCategoryWizard";
import { LengthOptionRow } from "./LengthOptionRow";

interface Props {
  sub: SubEntry;
  size: SizeEntry;
  controller: NewCategoryWizardController;
}

export function SizePricingPanel({ sub, size, controller }: Props) {
  const {
    toggleSize,
    selectSize,
    updateSizeName,
    deleteSize,
    addLengthOption,
    addPhotosToSize,
    removePhotoFromSize,
    getObjectUrl,
  } = controller;
  const expanded = sub.expandedSizeId === size.uid;
  const complete = isSizeComplete(size);
  const missingFields = Number(!size.name.trim()) + size.lengths.reduce((count, length) => count + Number(!(length.name ?? "").trim()) + Number(!(length.price ?? "").replace(/^\$/, "").trim()), 0);
  const nextIncomplete = sub.sizes.find((candidate) => candidate.uid !== size.uid && !isSizeComplete(candidate));

  return (
    <div id={`size-panel-${size.uid}`} className="scroll-mt-6 rounded-md border border-line">
      <div className="flex items-center gap-2 p-2 pl-3">
        <button type="button" onClick={() => toggleSize(sub.uid, size.uid)} aria-expanded={expanded} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left">
          {expanded ? <ChevronDown className="size-4 shrink-0 text-faint" /> : <ChevronRight className="size-4 shrink-0 text-faint" />}
          <span className="truncate font-medium">{size.name || "Size without a name"}</span>
          <span className="shrink-0 text-soft">{plural(size.lengths.length, "length")}</span>
        </button>
        <AdminBadge tone={complete ? "success" : "warning"}>{complete ? "Complete" : `${missingFields} missing`}</AdminBadge>
        <AdminIconButton label={`Remove ${size.name}`} ghost danger onClick={() => deleteSize(sub.uid, size.uid)}><Trash2 /></AdminIconButton>
      </div>
      {expanded && <div className="space-y-4 border-t border-line p-3">
        <AdminField label="Size name" required className="max-w-xs"><input value={size.name} onChange={(event) => updateSizeName(sub.uid, size.uid, event.target.value)} className="admin-input" /></AdminField>
        <div>
          <p className="admin-label">Lengths and prices<span className="admin-required" aria-hidden="true"> *</span></p>
          <div aria-hidden="true" className="admin-meta mb-1 grid grid-cols-[1rem_minmax(0,1fr)_6rem_2.5rem] gap-2 md:grid-cols-[1rem_minmax(0,1fr)_7rem_minmax(0,1.3fr)_2.5rem]"><span /><span>Length</span><span>Price ($)</span><span className="max-md:hidden">Note (optional)</span></div>
          <div className="space-y-2">{size.lengths.map((length, index) => <LengthOptionRow key={length.uid} subUid={sub.uid} size={size} length={length} index={index} controller={controller} />)}</div>
          <AdminButton size="sm" className="mt-3" onClick={() => addLengthOption(sub.uid, size.uid)}><Plus />Add length</AdminButton>
        </div>
        <div>
          <p className="admin-label">Photos <span className="admin-optional">(optional)</span></p>
          <div className="flex flex-wrap gap-2">
            {size.photos.map((photo, index) => <AdminPhoto key={index} src={getObjectUrl(photo)} alt={`${size.name} photo ${index + 1}`} className="size-20" onRemove={() => removePhotoFromSize(sub.uid, size.uid, index)} />)}
            <AdminAddPhoto multiple className="size-20" onFiles={(files) => addPhotosToSize(sub.uid, size.uid, files)} />
          </div>
        </div>
        {complete && nextIncomplete && <AdminButton onClick={() => selectSize(sub.uid, nextIncomplete.uid)}>Next: {nextIncomplete.name}<ChevronRight /></AdminButton>}
      </div>}
    </div>
  );
}
