import { AdminAlert, AdminButton } from "@/components/admin/AdminUI";
import { cn } from "@/lib/utils";

const STEPS = ["Name", "Photos", "Styles", "Done"];

export function WizardErrorBanner({ error, onDismiss }: { error: string | null; onDismiss: () => void }) {
  return error ? <AdminAlert tone="error" onDismiss={onDismiss}>{error}</AdminAlert> : null;
}

export function WizardNavRow({ onBack, onCancel, onNext, nextLabel = "Next", nextDisabled = false, busy = false }: {
  onBack?: () => void;
  onCancel?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
      {onBack ? <AdminButton onClick={onBack} disabled={busy}>Back</AdminButton> : onCancel ? <AdminButton onClick={onCancel}>Cancel</AdminButton> : <span />}
      <AdminButton variant="primary" onClick={onNext} disabled={nextDisabled} loading={busy}>{busy ? "Saving…" : nextLabel}</AdminButton>
    </div>
  );
}

export function WizardProgressBar({ step }: { step: number }) {
  return (
    <ol aria-label="Steps" className="grid grid-cols-4 gap-2">
      {STEPS.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined} className={cn("border-t-2 pt-1.5 text-xs", index <= step ? "border-strong" : "border-line", index === step ? "font-medium" : "text-faint")}>{label}</li>)}
    </ol>
  );
}
