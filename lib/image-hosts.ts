/** Outside photos the image resizer may handle: only our own backend's photo folders. */
export const PHOTO_PATHS = ["/api/gallery/image/", "/Gallery/", "/uploads/"];

export function photoHosts(...backendUrls: (string | undefined)[]): string[] {
  const hosts = backendUrls.flatMap((url) => {
    try {
      const { protocol, hostname } = new URL(url || "");
      return protocol === "https:" ? [hostname] : [];
    } catch {
      return [];
    }
  });
  return [...new Set(["backend-hairbraiding.onrender.com", ...hosts])];
}
