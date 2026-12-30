"use client";

/* What the email and text message editors have in common. */
import { RotateCcw } from "lucide-react";
import { AdminButton, AdminField, AdminListItem } from "@/components/admin/AdminUI";
import { friendlyVariableLabel } from "@/lib/message-template-labels";

type Draft = { templateKey: string; displayName: string; category: string; customized: boolean };

export function DraftList({ groups, selectedKey, onChoose }: { groups: Record<string, Draft[]>; selectedKey: string; onChoose: (key: string) => void }) {
  return <>{Object.entries(groups).map(([category, drafts]) => (
    <section key={category}>
      <h3 className="border-b border-line bg-subtle px-4 py-2 text-xs font-medium text-soft">{category}</h3>
      {drafts.map(draft => (
        <AdminListItem key={draft.templateKey} current={selectedKey === draft.templateKey} onClick={() => onChoose(draft.templateKey)}>
          <span className="flex items-center justify-between gap-2"><span className="font-medium">{draft.displayName}</span>{draft.customized && <span className="admin-meta shrink-0">Edited</span>}</span>
        </AdminListItem>
      ))}
    </section>
  ))}</>;
}

export function InsertDetail({ variables, value, onChange, onInsert }: { variables: string[]; value: string; onChange: (variable: string) => void; onInsert: (variable: string) => void }) {
  if (!variables.length) return null;
  return (
    <div className="flex items-end gap-2">
      <AdminField label="Add a customer detail" className="flex-1">
        <select value={value} onChange={event => onChange(event.target.value)} className="admin-input">
          {variables.map(variable => <option key={variable} value={variable}>{friendlyVariableLabel(variable)}</option>)}
        </select>
      </AdminField>
      <AdminButton type="button" disabled={!value} onClick={() => onInsert(value)}>Insert</AdminButton>
    </div>
  );
}

export function DraftFooter({ customized, updatedBy, restoring, onRestore }: { customized: boolean; updatedBy?: string; restoring: boolean; onRestore: () => void }) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <p className="text-soft">{customized ? `Edited${updatedBy ? ` by ${updatedBy}` : ""}` : "This is the original wording."}</p>
      {customized && <AdminButton onClick={onRestore} loading={restoring}>{!restoring && <RotateCcw />}Restore original</AdminButton>}
    </div>
  );
}
