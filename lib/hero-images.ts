const BACKEND_API_URL = (
  process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "https://backend-hairbraiding.onrender.com"
).replace(/\/$/, "");

export const MAX_HERO_IMAGES = 5;

export type HeroImage = {
  imageUrl: string;
  focalPosition: "top" | "center" | "bottom";
};

type BackendImage = {
  imageUrl?: string;
  focalPosition?: "top" | "center" | "bottom";
};

function toPublicHeroImageUrl(imageUrl?: string): string | null {
  if (!imageUrl) {
    return null;
  }

  // Supports a full URL if the backend ever returns one.
  if (
    imageUrl.startsWith("http://") ||
    imageUrl.startsWith("https://")
  ) {
    return imageUrl;
  }

  // New database format:
  // /api/gallery/image/filename.jpg
  if (imageUrl.startsWith("/api/gallery/image/")) {
    return `${BACKEND_API_URL}${imageUrl}`;
  }

  // Existing database format:
  // /Gallery/uploads/filename.jpg
  const filename = imageUrl.split("/").filter(Boolean).pop();

  if (!filename) {
    return null;
  }

  return `${BACKEND_API_URL}/api/gallery/image/${encodeURIComponent(filename)}`;
}

/** The hero photos chosen in admin, in order. Throws when the backend cannot answer. */
export async function readHeroImages(options?: { revalidateSeconds?: number }): Promise<HeroImage[]> {
  const response = await fetch(`${BACKEND_API_URL}/api/gallery?isHero=true`, {
    ...(options?.revalidateSeconds
      ? { next: { revalidate: options.revalidateSeconds } }
      : { cache: "no-store" as const }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch hero images: ${response.status}`);
  }

  const data: BackendImage[] = await response.json();
  if (!Array.isArray(data)) return [];

  return data
    .map((item) => {
      const imageUrl = toPublicHeroImageUrl(item.imageUrl);
      return imageUrl ? { imageUrl, focalPosition: item.focalPosition || "center" } : null;
    })
    .filter((image): image is HeroImage => Boolean(image))
    .slice(0, MAX_HERO_IMAGES);
}

/** For the homepage: an empty list lets the browser ask again instead of breaking the page. */
export async function readInitialHeroImages(): Promise<HeroImage[]> {
  try {
    return await readHeroImages({ revalidateSeconds: 300 });
  } catch (error) {
    console.error("Hero images were not ready for the page:", error);
    return [];
  }
}
