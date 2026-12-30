"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from "lucide-react";
import { AdminIconButton } from "@/components/admin/AdminUI";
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
  const menuId = useId();
  const currentGroup = NAVIGATION.find(group => group.sections.some(section => section.id === currentSection))?.label;
  const [openGroups, setOpenGroups] = useState<(string | undefined)[]>([currentGroup]);
  // Going to a page opens its group, however the page was reached.
  const [shownSection, setShownSection] = useState(currentSection);
  if (shownSection !== currentSection) {
    setShownSection(currentSection);
    if (!openGroups.includes(currentGroup)) setOpenGroups([...openGroups, currentGroup]);
  }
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

        <nav aria-label="Admin" className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {NAVIGATION.map(({ label: groupLabel, icon: GroupIcon, sections }) => {
            const open = !GroupIcon || openGroups.includes(groupLabel);
            const listId = `${menuId}-${sections[0].id}`;
            return (
              <div key={groupLabel} className={cn(GroupIcon && isCollapsed && "lg:mt-2 lg:border-t lg:border-line lg:pt-2")}>
                {GroupIcon && <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpenGroups(open ? openGroups.filter(item => item !== groupLabel) : [...openGroups, groupLabel])} className={cn(row, "hover:bg-fill", !open && groupLabel === currentGroup && "font-medium", wide)}>
                  <GroupIcon className="size-4 text-faint" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{groupLabel}</span>
                  <ChevronDown className={cn("size-4 text-faint transition-transform", open && "rotate-180")} aria-hidden="true" />
                </button>}
                {/* The narrow version has no group names to open, so it shows every icon. */}
                <ul id={listId} className={cn("space-y-0.5", !open && (isCollapsed ? "max-lg:hidden" : "hidden"))}>
                  {sections.map(({ id, label, icon: Icon }) => {
                    const active = currentSection === id;
                    const unread = id === "inbox" ? unreadInboxCount : 0;
                    return (
                      <li key={id}>
                        <button type="button" onClick={() => go(id)} aria-current={active ? "page" : undefined} title={isCollapsed ? label : undefined} aria-label={unread ? `${label}, ${unread} unread` : isCollapsed ? label : undefined}
                          className={cn(row, "relative", GroupIcon && "pl-10", active ? "bg-brand font-medium text-on-brand" : "hover:bg-fill")}>
                          <Icon className={cn("size-4", !active && "text-faint", GroupIcon && (isCollapsed ? "max-lg:hidden" : "hidden"))} aria-hidden="true" />
                          <span className={cn("min-w-0 flex-1 truncate", wide)}>{label}</span>
                          {unread > 0 && <span className={cn("min-w-5 rounded-full bg-error-solid px-1.5 py-0.5 text-center text-xs font-medium leading-4 text-white", isCollapsed && "lg:absolute lg:right-1 lg:top-0 lg:min-w-0 lg:px-1 lg:py-0")}>{unread > 99 ? "99+" : unread}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className={cn("flex shrink-0 items-center gap-1 border-t border-line p-2", isCollapsed && "lg:flex-col")}>
          <button type="button" onClick={() => go("profile")} aria-current={currentSection === "profile" ? "page" : undefined} title={isCollapsed ? `${adminName}: profile` : "Profile"} aria-label={`${adminName}, profile`} className={cn(row, "min-w-0 flex-1 px-2", isCollapsed && "lg:flex-none", currentSection === "profile" ? "bg-brand text-on-brand" : "hover:bg-fill")}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-xs font-medium text-ink" aria-hidden="true">{adminName.trim().charAt(0).toUpperCase() || "A"}</span>
            <span className={cn("min-w-0 flex-1 truncate font-medium", wide)}>{adminName}</span>
          </button>
          <AdminIconButton label={isDarkMode ? "Use light mode" : "Use dark mode"} ghost onClick={toggleDarkMode}>{isDarkMode ? <Sun /> : <Moon />}</AdminIconButton>
          <AdminIconButton label="Sign out" ghost onClick={onLogout}><LogOut /></AdminIconButton>
        </div>
      </div>
    </>
  );
}
