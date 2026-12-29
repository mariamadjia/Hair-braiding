"use client";

import { useEffect, useState } from "react";
import { LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from "lucide-react";
import { AdminBadge, AdminIconButton } from "@/components/admin/AdminUI";
import { cn } from "@/lib/utils";
import { useTheme } from "../context/ThemeContext";
import { NAVIGATION } from "../navigation";

interface SidebarProps {
  currentSection: string;
  onSectionChange: (section: string) => void;
  onLogout: () => void;
  adminName?: string;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  unreadInboxCount?: number;
}

export function AdminSidebar({ currentSection, onSectionChange, onLogout, adminName = "Admin", isMobileOpen = false, onMobileClose, unreadInboxCount = 0 }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { isDarkMode, toggleDarkMode } = useTheme();
  // The narrow version is for computers only. On phones and tablets the menu always shows names.
  const wide = isCollapsed ? "lg:hidden" : "";
  const row = cn("flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm lg:min-h-9", isCollapsed && "lg:justify-center lg:px-0");

  useEffect(() => {
    if (!isMobileOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onMobileClose?.(); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [isMobileOpen, onMobileClose]);

  const go = (section: string) => {
    onSectionChange(section);
    onMobileClose?.();
  };

  return (
    <>
      {isMobileOpen && <button type="button" aria-label="Close menu" onClick={onMobileClose} className="fixed inset-0 z-40 bg-black/45 lg:hidden" />}
      <div className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(17rem,86vw)] shrink-0 flex-col border-r border-line bg-surface transition-[translate,visibility] duration-200 lg:visible lg:static lg:z-auto lg:translate-x-0",
        isMobileOpen ? "translate-x-0" : "invisible -translate-x-full",
        isCollapsed ? "lg:w-16" : "lg:w-60",
      )}>
        <div className={cn("flex h-14 shrink-0 items-center justify-between border-b border-line pl-5 pr-3", isCollapsed && "lg:justify-center lg:px-0")}>
          <span className={cn("font-semibold", wide)}>AH Braiding</span>
          <AdminIconButton label="Close menu" ghost onClick={onMobileClose} className="lg:hidden"><X /></AdminIconButton>
          <AdminIconButton label={isCollapsed ? "Show menu names" : "Hide menu names"} ghost size="sm" onClick={() => setIsCollapsed(!isCollapsed)} className="hidden lg:inline-flex">
            {isCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </AdminIconButton>
        </div>

        <nav aria-label="Admin" className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
          {NAVIGATION.map(group => (
            <div key={group.label}>
              <p className={cn("admin-meta px-3 pb-1", wide)}>{group.label}</p>
              <ul className="space-y-0.5">
                {group.sections.map(({ id, label, icon: Icon, comingSoon }) => {
                  const active = currentSection === id;
                  const unread = id === "inbox" ? unreadInboxCount : 0;
                  return (
                    <li key={id}>
                      <button type="button" onClick={() => go(id)} aria-current={active ? "page" : undefined} title={isCollapsed ? label : undefined} aria-label={unread ? `${label}, ${unread} unread` : isCollapsed ? label : undefined}
                        className={cn(row, "relative", active ? "bg-brand font-medium text-on-brand" : "hover:bg-fill")}>
                        <Icon className={cn("size-4", !active && "text-faint")} aria-hidden="true" />
                        <span className={cn("min-w-0 flex-1 truncate", wide)}>{label}</span>
                        {comingSoon && <AdminBadge className={wide}>Soon</AdminBadge>}
                        {unread > 0 && <span className={cn("min-w-5 rounded-full bg-error-solid px-1.5 py-0.5 text-center text-xs font-medium leading-4 text-white", isCollapsed && "lg:absolute lg:right-1 lg:top-0 lg:min-w-0 lg:px-1 lg:py-0")}>{unread > 99 ? "99+" : unread}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-0.5 border-t border-line px-2 py-2">
          <button type="button" onClick={() => go("profile")} aria-current={currentSection === "profile" ? "page" : undefined} title={isCollapsed ? `${adminName}: profile` : undefined} aria-label={`${adminName}, profile`} className={cn(row, "py-1.5", currentSection === "profile" ? "bg-brand text-on-brand" : "hover:bg-fill")}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-xs font-medium text-ink" aria-hidden="true">{adminName.trim().charAt(0).toUpperCase() || "A"}</span>
            <span className={cn("min-w-0 flex-1", wide)}>
              <span className="block truncate font-medium">{adminName}</span>
              <span className={cn("block text-xs", currentSection === "profile" ? "text-on-brand" : "text-faint")}>Profile</span>
            </span>
          </button>
          <button type="button" role="switch" aria-checked={isDarkMode} aria-label="Dark mode" title={isCollapsed ? "Dark mode" : undefined} onClick={toggleDarkMode} className={cn(row, "hover:bg-fill")}>
            {isDarkMode ? <Moon className="size-4 text-faint" /> : <Sun className="size-4 text-faint" />}
            <span className={cn("flex-1", wide)}>Dark mode</span>
            <span aria-hidden="true" className={cn("text-xs text-faint", wide)}>{isDarkMode ? "On" : "Off"}</span>
          </button>
          <button type="button" onClick={onLogout} title={isCollapsed ? "Sign out" : undefined} aria-label="Sign out" className={cn(row, "hover:bg-fill")}>
            <LogOut className="size-4 text-faint" /><span className={wide}>Sign out</span>
          </button>
        </div>
      </div>
    </>
  );
}
