"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Menu, Moon, Sun } from "lucide-react";
import { AdminIconButton } from "@/components/admin/AdminUI";
import { NotificationBell } from "@/components/NotificationBell";
import { authApi } from "@/lib/api/auth";
import { cn } from "@/lib/utils";
import { useTheme } from "../context/ThemeContext";
import { AdminSidebar } from "./AdminSidebar";
import { sectionTrail } from "../navigation";

/** The menu, the top bar and the scrolling page area around every admin screen. */
export function AdminFrame({ section, crumb, token, adminName, unreadInboxCount, onUnreadInboxCount, onNavigate, onLogout, children }: {
  section: string;
  /** The item being looked at inside the section, such as a category name. */
  crumb?: ReactNode;
  token: string;
  adminName?: string;
  unreadInboxCount: number;
  onUnreadInboxCount: (count: number) => void;
  onNavigate: (section: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isDarkMode, toggleDarkMode } = useTheme();
  const content = useRef<HTMLDivElement>(null);
  const trail = [...sectionTrail(section), ...(crumb ? [crumb] : [])];

  // A new page always starts at the top.
  useEffect(() => { content.current?.scrollTo?.(0, 0); }, [section, crumb]);

  return (
    <div className="flex h-dvh bg-canvas text-ink print:block print:h-auto">
      <div className="contents print:hidden"><AdminSidebar currentSection={section} onSectionChange={onNavigate} onLogout={onLogout} adminName={adminName} isMobileOpen={menuOpen} onMobileClose={() => setMenuOpen(false)} unreadInboxCount={unreadInboxCount} /></div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface pl-2 pr-3 print:hidden sm:pr-5 lg:pl-8 lg:pr-6">
          <div className="flex min-w-0 items-center gap-1">
            <AdminIconButton label="Open menu" ghost onClick={() => setMenuOpen(true)} className="lg:hidden"><Menu /></AdminIconButton>
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex min-w-0 items-center gap-1.5 text-soft">
                {trail.map((part, index) => {
                  const last = index === trail.length - 1;
                  return (
                    <li key={index} aria-current={last ? "page" : undefined} className={cn("flex items-center gap-1.5", last ? "min-w-0 font-medium text-ink" : "shrink-0 max-sm:hidden")}>
                      {index > 0 && <ChevronRight className="size-3.5 text-faint max-sm:hidden" aria-hidden="true" />}
                      {!last && index > 0 ? <button type="button" onClick={() => onNavigate(section)} className="hover:text-ink hover:underline">{part}</button> : <span className="truncate">{part}</span>}
                    </li>
                  );
                })}
              </ol>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <AdminIconButton label={isDarkMode ? "Turn on light mode" : "Turn on dark mode"} ghost onClick={toggleDarkMode}>{isDarkMode ? <Sun /> : <Moon />}</AdminIconButton>
            <NotificationBell token={token} onNavigate={onNavigate} onInboxUnreadCountChange={onUnreadInboxCount} />
          </div>
        </div>
        <div ref={content} data-main className="relative min-h-0 flex-1 overflow-y-auto print:overflow-visible">{children}</div>
      </div>
    </div>
  );
}

/** The same frame for admin pages that have their own web address. */
export function AdminRouteFrame({ section, children }: { section: string; children: ReactNode }) {
  const router = useRouter();
  const [adminName, setAdminName] = useState<string>();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    authApi.session().then(({ admin }) => setAdminName(`${admin.firstName} ${admin.lastName}`.trim()), () => undefined);
  }, []);
  return (
    <AdminFrame section={section} token="cookie-session" adminName={adminName} unreadInboxCount={unread} onUnreadInboxCount={setUnread} onNavigate={next => router.push(`/admin?section=${next}`)} onLogout={async () => { await authApi.logout(); router.push("/admin"); }}>
      {children}
    </AdminFrame>
  );
}
