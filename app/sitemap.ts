import type { MetadataRoute } from "next";
import { readBookingData } from "@/lib/categories-store";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://ahbraiding.com";
  const categories = await readBookingData({ revalidateSeconds: 300 });
  const bookingPages: MetadataRoute.Sitemap = categories.flatMap(category => [
    { url: `${baseUrl}/booking/${encodeURIComponent(category.slug)}`, changeFrequency: "weekly" as const, priority: 0.8 },
    ...(category.subcategories ?? []).map(style => ({
      url: `${baseUrl}/booking/${encodeURIComponent(category.slug)}/${encodeURIComponent(style.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ]);

  return [
    { url: baseUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/services`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/pricing`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/gallery`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/san-antonio-hair-braiding`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/contact`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/terms`, changeFrequency: "yearly", priority: 0.3 },
    ...bookingPages,
  ];
}
