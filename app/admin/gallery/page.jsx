"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AdminLoading } from "@/components/admin/AdminUI";

export default function AdminGalleryPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin?section=gallery");
  }, [router]);

  return <AdminLoading label="Opening the gallery…" />;
}
