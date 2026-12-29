import { AdminRouteFrame } from "../components/AdminFrame";

export default function AdminGalleryLayout({ children }: { children: React.ReactNode }) {
  return <AdminRouteFrame section="gallery">{children}</AdminRouteFrame>;
}
