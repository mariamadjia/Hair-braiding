"use client";

import { AdminAddPhoto, AdminButton, AdminCard, AdminField, AdminPage, AdminPageHeader, AdminPhoto, confirmDiscard } from "@/components/admin/AdminUI";
import { plural } from "@/lib/admin-format";
import type { WizardProps } from "./new-category-wizard/model";
import { useNewCategoryWizard } from "./new-category-wizard/useNewCategoryWizard";
import { SubcategoriesStep } from "./new-category-wizard/SubcategoriesStep";
import { WizardErrorBanner, WizardNavRow, WizardProgressBar } from "./new-category-wizard/WizardChrome";

export function NewCategoryWizard(props: WizardProps) {
  const controller = useNewCategoryWizard(props);
  const {
    step,
    setStep,
    error,
    clearError,
    busy,
    catName,
    setCatName,
    catNameError,
    setCatNameError,
    imageFiles,
    photoOk,
    getImageObjectUrl,
    addCategoryPhoto,
    removeCategoryPhoto,
    handleStep0Next,
    handleStep1Next,
    createdCat,
    filledSubs,
    finishWizard,
  } = controller;

  const started = Boolean(catName.trim() || imageFiles.length);
  const cancel = async () => { if (!started || await confirmDiscard("this new category")) props.onCancel(); };

  return (
    <AdminPage narrow>
      <AdminPageHeader title="New category" description="Add a group of styles customers can book." back={step < 3 && !busy ? { label: "All services", onClick: () => void cancel() } : undefined} />
      <WizardProgressBar step={step} />
      <AdminCard className="admin-card-body space-y-5">
        {step === 0 && <>
          <WizardErrorBanner error={error} onDismiss={clearError} />
          <AdminField label="Category name" required error={catNameError} hint="For example, box braids. You can change it later.">
            <input className="admin-input" value={catName} aria-invalid={Boolean(catNameError)} onChange={(event) => { setCatName(event.target.value); setCatNameError(""); }} onKeyDown={(event) => event.key === "Enter" && handleStep0Next()} aria-required autoFocus />
          </AdminField>
          <WizardNavRow onCancel={() => void cancel()} onNext={handleStep0Next} nextDisabled={!catName.trim()} busy={busy} />
        </>}

        {step === 1 && <>
          <div><h2 className="admin-section-title">Photos of {catName.trim()}</h2><p className="text-soft">Add 3 to 5 photos. Customers see them in the gallery.</p></div>
          <WizardErrorBanner error={error} onDismiss={clearError} />
          <div>
            <div className="flex flex-wrap gap-3">
              {imageFiles.map((file, index) => <AdminPhoto key={index} src={getImageObjectUrl(file)} alt={`photo ${index + 1}`} className="size-32" onRemove={() => removeCategoryPhoto(index)} />)}
              {imageFiles.length < 5 && <AdminAddPhoto className="size-32" onFiles={(files) => addCategoryPhoto(files[0])} />}
            </div>
            <p role="status" className="admin-helper">{photoOk ? `${plural(imageFiles.length, "photo")} ready.` : `Add ${3 - imageFiles.length} more to continue.`}</p>
          </div>
          <WizardNavRow onBack={() => setStep(0)} onNext={handleStep1Next} nextDisabled={!photoOk} busy={busy} />
        </>}

        {step === 2 && <SubcategoriesStep controller={controller} />}

        {step === 3 && <>
          <div><h2 className="admin-section-title">“{createdCat?.name}” is ready</h2><p className="mt-1 text-soft">It has {plural(imageFiles.length, "photo")} and {plural(filledSubs.length, "style")}: {filledSubs.map((entry) => entry.name.trim()).join(", ")}. You can add more from the Services page.</p></div>
          <AdminButton variant="primary" onClick={finishWizard}>Go to services</AdminButton>
        </>}
      </AdminCard>
    </AdminPage>
  );
}
