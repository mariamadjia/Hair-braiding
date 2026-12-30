import { BarChart3, Calendar, Clock, DollarSign, Home, Image as ImageIcon, Inbox, LayoutDashboard, Mail, Scissors, Settings, UserCog, UserRound, Users, type LucideIcon } from "lucide-react";

/** The one list of admin sections. The menu, the top bar and the page titles all read their names from here. */
export type AdminSection = { id: string; label: string; icon: LucideIcon };
/** A group with an icon is folded in the menu until it is opened. The others always show. */
export type AdminSectionGroup = { label: string; icon?: LucideIcon; sections: AdminSection[] };

export const NAVIGATION: AdminSectionGroup[] = [
  { label: "Salon", sections: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "bookings", label: "Appointments", icon: Calendar },
    { id: "inbox", label: "Inbox", icon: Inbox },
    { id: "customers", label: "Customers", icon: Users },
    { id: "availability", label: "Availability", icon: Clock },
    { id: "reports", label: "Reports", icon: BarChart3 },
  ] },
  { label: "Services and website", icon: Scissors, sections: [
    { id: "categories", label: "Services", icon: Scissors },
    { id: "pricing", label: "Pricing", icon: DollarSign },
    { id: "homepage", label: "Homepage", icon: Home },
    { id: "gallery", label: "Gallery", icon: ImageIcon },
  ] },
  { label: "Settings", icon: Settings, sections: [
    { id: "staff", label: "Employees", icon: UserRound },
    { id: "administrators", label: "Administrators", icon: UserCog },
    { id: "notifications", label: "Notifications", icon: Mail },
  ] },
];

/** Where a section sits, such as ["Settings", "Administrators"]. */
export function sectionTrail(id: string): string[] {
  if (id === "profile") return ["Profile"];
  for (const group of NAVIGATION) {
    const section = group.sections.find(item => item.id === id);
    if (section) return [group.label, section.label];
  }
  return [id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ")];
}
