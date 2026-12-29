import { BarChart3, Building2, Calendar, Clock, DollarSign, FileText, Home, Image as ImageIcon, Inbox, LayoutDashboard, Mail, Scissors, Shield, UserCog, UserRound, Users, type LucideIcon } from "lucide-react";

/** The one list of admin sections. The menu, the top bar and the page titles all read their names from here. */
export type AdminSection = { id: string; label: string; icon: LucideIcon; comingSoon?: boolean };

export const NAVIGATION: { label: string; sections: AdminSection[] }[] = [
  { label: "Salon", sections: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "bookings", label: "Appointments", icon: Calendar },
    { id: "inbox", label: "Inbox", icon: Inbox },
    { id: "availability", label: "Availability", icon: Clock },
    { id: "customers", label: "Customers", icon: Users },
    { id: "staff", label: "Employees", icon: UserRound },
    { id: "reports", label: "Reports", icon: BarChart3 },
  ] },
  { label: "Services and prices", sections: [
    { id: "categories", label: "Services", icon: Scissors },
    { id: "pricing", label: "Pricing", icon: DollarSign },
  ] },
  { label: "Website", sections: [
    { id: "homepage", label: "Homepage", icon: Home },
    { id: "services-content", label: "Services page", icon: FileText },
    { id: "gallery", label: "Gallery", icon: ImageIcon },
  ] },
  { label: "Settings", sections: [
    { id: "administrators", label: "Administrators", icon: UserCog },
    { id: "notifications", label: "Notifications", icon: Mail },
    { id: "general", label: "Business information", icon: Building2, comingSoon: true },
    { id: "security", label: "Security", icon: Shield, comingSoon: true },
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
