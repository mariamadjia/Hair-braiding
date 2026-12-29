import type { Metadata } from "next";
import { AdminMessages } from "@/components/admin/AdminUI";
import "@/components/admin/admin.css";

export const metadata: Metadata = {
    title: "Admin",
    robots: { index: false, follow: false },
};

export default function AdminLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <div className="admin-shell contents">{children}<AdminMessages /></div>;
}
