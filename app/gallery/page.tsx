import { readGalleryCategories } from "@/lib/gallery-data";
import GalleryPage from "./GalleryPage";

export const revalidate = 300;

export default async function Page() {
    return <GalleryPage initialCategories={await readGalleryCategories()} />;
}
