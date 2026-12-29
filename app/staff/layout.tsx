import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminMessages } from "@/components/admin/AdminUI";
import "@/components/admin/admin.css";

export const metadata: Metadata = {
    title: "Staff",
    robots: { index: false, follow: false },
};

export default function StaffLayout({ children }: { children: ReactNode }) {
    return <div className="admin-shell contents">{children}<AdminMessages /></div>;
}
