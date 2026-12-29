"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { toProxyUrl } from "@/lib/utils/image";

export type SizeGuideProfile = { id: number; guideKey: string; displayName: string; imageUrl?: string | null; displayOrder: number };
export type GuideSettings = { lengthGuideEnabled: boolean; sizeGuideEnabled: boolean; lengthGuideImageUrl?: string | null; sizes: SizeGuideProfile[] };

export function guideKeyForSize(name?: string | null) {
  const key = (name || "").toLowerCase().replace(/[^a-z]/g, "");
  if (key === "extrasmall" || key === "xs") return "xsmall";
  return key;
}

/** The guide for a size. Sizes with other names, such as "Small(10-12 braids)", have none. */
export function sizeGuideFor(item: { name?: string; sizeGuideKey?: string } | null | undefined, guides: GuideSettings | null) {
  return item ? guides?.sizes.find(size => size.guideKey === (item.sizeGuideKey || guideKeyForSize(item.name))) : undefined;
}

export type ComparedSize = { guideKey: string; name: string; imageUrl: string };

/** About how many braids each size takes, as written on the guide pictures. Change both together. */
const BRAID_COUNTS: Record<string, number> = { large: 22, medium: 48, smedium: 73, small: 96, xsmall: 113 };
export const braidCountLabel = (guideKey: string) => BRAID_COUNTS[guideKey] ? `About ${BRAID_COUNTS[guideKey]} braids` : null;

/** Guides run from the smallest braids to the biggest. Customers and the admin see the biggest first. */
export const biggestFirst = (sizes: readonly SizeGuideProfile[]) => [...sizes].sort((a, b) => b.displayOrder - a.displayOrder);

/** The sizes to show side by side: only those offered that have a picture, and nothing while the guide is off. */
export function comparedSizes<T extends { name: string; sizeGuideKey?: string }>(items: readonly T[], guides: GuideSettings | null) {
  if (!guides?.sizeGuideEnabled) return [];
  return biggestFirst(guides.sizes).flatMap(guide => {
    const index = items.findIndex(item => sizeGuideFor(item, guides) === guide);
    return guide.imageUrl && index >= 0 ? [{ guideKey: guide.guideKey, name: guide.displayName, imageUrl: guide.imageUrl, index }] : [];
  });
}

export function useGuideSettings() {
  const [guides, setGuides] = useState<GuideSettings | null>(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/guides`).then(response => response.ok ? response.json() : null).then(setGuides).catch(() => setGuides(null));
  }, []);
  return guides;
}

export function guideImageUrl(value?: string | null) { return value ? toProxyUrl(value) : ""; }
