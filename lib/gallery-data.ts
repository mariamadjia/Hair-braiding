import { API_BASE_URL } from "./config/api";

/** The gallery's categories, styles and photos, so the page arrives with them already in it. */
export async function readGalleryCategories(): Promise<unknown[]> {
    try {
        const response = await fetch(`${API_BASE_URL}/api/categories/gallery`, {
            next: { revalidate: 300 },
            signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) throw new Error(`Failed to fetch gallery: ${response.status}`);
        // Older records name the upload folder. The image address is the same on the server and in the browser.
        const data = JSON.parse((await response.text()).replaceAll('"/Gallery/uploads/', '"/api/gallery/image/'));
        return Array.isArray(data) ? data : [];
    } catch (error) {
        // An empty list lets the browser ask again instead of breaking the page.
        console.error("Gallery was not ready for the page:", error);
        return [];
    }
}
