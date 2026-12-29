import { Check, Plus, Trash2, X } from "lucide-react";
import { AdminAddPhoto, AdminAlert, AdminBadge, AdminButton, AdminField, AdminIconButton, AdminPhoto } from "@/components/admin/AdminUI";
import { isSizeComplete, PRESET_SIZES, type SubEntry } from "./model";
import type { NewCategoryWizardController } from "./useNewCategoryWizard";
import { SizePricingPanel } from "./SizePricingPanel";
import { WizardErrorBanner, WizardNavRow } from "./WizardChrome";

interface Props {
  controller: NewCategoryWizardController;
}

function SizeSelector({ sub, controller }: { sub: SubEntry; controller: NewCategoryWizardController }) {
  const {
    customSizeSubUid,
    customSizeName,
    setCustomSizeSubUid,
    setCustomSizeName,
    commitCustomSize,
    togglePresetSize,
    deleteSize,
  } = controller;
  const customSizes = sub.sizes.filter((size) => !PRESET_SIZES.some((name) => name.toLowerCase() === size.name.toLowerCase()));

  return (
    <fieldset>
      <legend className="admin-label">Sizes<span className="admin-required" aria-hidden="true"> *</span></legend>
      <div className="flex flex-wrap gap-2">
        {PRESET_SIZES.map((name) => {
          const active = sub.sizes.some((size) => size.name.toLowerCase() === name.toLowerCase());
          return <button key={name} type="button" onClick={() => togglePresetSize(sub.uid, name)} aria-pressed={active} className="admin-choice">{name}{active && <Check className="size-4" aria-hidden />}</button>;
        })}
        {customSizes.map((size) => <button key={size.uid} type="button" onClick={() => deleteSize(sub.uid, size.uid)} aria-pressed="true" className="admin-choice">{size.name}<Check className="size-4" aria-hidden /></button>)}
        {customSizeSubUid === sub.uid ? (
          <div className="flex items-center gap-1">
            <input autoFocus value={customSizeName} onChange={(event) => setCustomSizeName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitCustomSize(sub.uid); } if (event.key === "Escape") { setCustomSizeSubUid(null); setCustomSizeName(""); } }} aria-label="Name of the other size" className="admin-input !w-40" />
            <AdminIconButton label="Add this size" disabled={!customSizeName.trim()} onClick={() => commitCustomSize(sub.uid)}><Check /></AdminIconButton>
            <AdminIconButton label="Cancel" ghost onClick={() => { setCustomSizeSubUid(null); setCustomSizeName(""); }}><X /></AdminIconButton>
          </div>
        ) : <AdminButton variant="ghost" onClick={() => { setCustomSizeSubUid(sub.uid); setCustomSizeName(""); }}><Plus />Other size</AdminButton>}
      </div>
      <p className="admin-helper">{sub.sizes.length ? "Choose a size again to remove it." : "Choose every size you offer, then add its prices."}</p>
    </fieldset>
  );
}

function SubcategoryCard({ sub, index, count, controller }: { sub: SubEntry; index: number; count: number; controller: NewCategoryWizardController }) {
  const { subInputError, removeSubRow, updateSubName, getObjectUrl, removePhotoFromSub, addPhotosToSub } = controller;
  const complete = sub.name.trim().length >= 2 && sub.photos.length >= 1 && sub.sizes.length > 0 && sub.sizes.every(isSizeComplete);

  return (
    <section id={`subcategory-${sub.uid}`} aria-label={sub.name || `Style ${index + 1}`} className="scroll-mt-6 space-y-4 rounded-md border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="admin-subtitle flex items-center gap-2">Style {index + 1}{complete && <AdminBadge tone="success">Complete</AdminBadge>}</h3>
        {count > 1 && <AdminIconButton label={`Remove style ${index + 1}`} ghost danger onClick={() => removeSubRow(sub.uid)}><Trash2 /></AdminIconButton>}
      </div>
      <AdminField label="Style name" required hint="For example, knotless."><input className="admin-input" aria-invalid={Boolean(subInputError && !sub.name.trim())} value={sub.name} onChange={(event) => updateSubName(sub.uid, event.target.value)} /></AdminField>
      <div>
        <p className="admin-label">Photos<span className="admin-required" aria-hidden="true"> *</span></p>
        <div className="flex flex-wrap gap-2">
          {sub.photos.map((file, photoIndex) => <AdminPhoto key={photoIndex} src={getObjectUrl(file)} alt={`photo ${photoIndex + 1}`} onRemove={() => removePhotoFromSub(sub.uid, photoIndex)} />)}
          <AdminAddPhoto onFiles={(files) => addPhotosToSub(sub.uid, files)} />
        </div>
      </div>
      <SizeSelector sub={sub} controller={controller} />
      {sub.sizes.length > 0 && <div className="space-y-2">{sub.sizes.map((size) => <SizePricingPanel key={size.uid} sub={sub} size={size} controller={controller} />)}</div>}
    </section>
  );
}

export function SubcategoriesStep({ controller }: Props) {
  const { error, clearError, subEntries, subInputError, addSubRow, savePhase, busy, setStep, handleStep2Next } = controller;
  return <>
    <div><h2 className="admin-section-title">Styles</h2><p className="text-soft">Add each style with its photos, sizes and prices.</p></div>
    <WizardErrorBanner error={error} onDismiss={clearError} />
    {subEntries.map((sub, index) => <SubcategoryCard key={sub.uid} sub={sub} index={index} count={subEntries.length} controller={controller} />)}
    {subInputError && <AdminAlert tone="error">{subInputError}</AdminAlert>}
    <AdminButton onClick={addSubRow}><Plus />Add another style</AdminButton>
    {savePhase && <AdminAlert>{savePhase}</AdminAlert>}
    <WizardNavRow onBack={() => setStep(1)} onNext={handleStep2Next} nextLabel="Save category" busy={busy} />
  </>;
}
