import type { ReactNode } from "react";

/** The card around every sign-in and password screen. */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-sm">
        <p className="mb-4 text-center font-semibold">AH Braiding</p>
        <div className="admin-card p-5 sm:p-6">
          <h1 className="admin-page-title">{title}</h1>
          {description && <p className="mt-1 text-soft [overflow-wrap:anywhere]">{description}</p>}
          {children && <div className="mt-5 space-y-4">{children}</div>}
        </div>
        {footer && <div className="admin-meta mt-4 space-y-1 text-center">{footer}</div>}
      </div>
    </main>
  );
}
