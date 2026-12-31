"use client";

import { useEffect, useRef, useState } from "react";
import { getImageProps } from "next/image";
import Link from "next/link";
import SmartImage from "@/components/SmartImage";
import { focus, priceText, serif } from "@/lib/booking-styles";
import { canOptimizeImage } from "@/lib/utils/image";

const PHOTO = { width: 600, height: 800, sizes: "500px" };

// Long enough to cross other names on the way to the button without changing the photo.
const HOVER_DELAY = 150;

/** Fetches the first photo early, but only on the screens that show this picker (see pointer-wide in globals.css). */
function FirstPhotoPreload({ src }: { src: string }) {
  if (!canOptimizeImage(src)) return null;
  const { props } = getImageProps({ ...PHOTO, src, alt: "" });
  return (
    <link
      rel="preload"
      as="image"
      href={props.src}
      imageSrcSet={props.srcSet}
      imageSizes={props.sizes}
      media="(hover: hover) and (min-width: 64rem)"
      fetchPriority="high"
    />
  );
}

export interface PickerItem {
  slug: string;
  name: string;
  description: string | null;
  photo: string | null;
  photoPosition: string;
  price: string | null;
  /** What the button leads to, such as "7 styles". */
  count: string | null;
  href: string;
  button: string;
}

interface PhotoPickerProps {
  label: string;
  items: PickerItem[];
  testId: string;
  /** Fits a laptop screen without scrolling, and resting the mouse on a name also shows its photo. */
  compact?: boolean;
}

/** Computers with a mouse: clicking a name shows its photo, and one button opens it. */
export default function PhotoPicker({ label, items, testId, compact = false }: PhotoPickerProps) {
  const [shownSlug, setShownSlug] = useState(items[0].slug);
  const shown = items.find((item) => item.slug === shownSlug) ?? items[0];
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const show = (slug: string) => {
    clearTimeout(hoverTimer.current);
    setShownSlug(slug);
  };
  const showSoon = (slug: string) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setShownSlug(slug), HOVER_DELAY);
  };

  return (
    <div
      data-testid={testId}
      className="mx-auto hidden max-w-[1080px] grid-cols-[minmax(0,1fr)_46%] gap-[60px] pointer-wide:grid"
    >
      {compact && items[0].photo && <FirstPhotoPreload src={items[0].photo} />}
      <div role="group" aria-label={label} className="divide-y divide-[#E6E2DF] dark:divide-neutral-800">
        {items.map((item) => {
          const isShown = item.slug === shown.slug;
          return (
            <button
              key={item.slug}
              type="button"
              aria-pressed={isShown}
              onClick={() => show(item.slug)}
              onMouseEnter={compact ? () => showSoon(item.slug) : undefined}
              onMouseLeave={compact ? () => clearTimeout(hoverTimer.current) : undefined}
              className={`${focus} flex ${compact ? "h-[70px]" : "h-20"} w-full cursor-pointer items-center gap-5 px-[18px] text-left transition-colors hover:bg-[#F7F3F0] dark:hover:bg-neutral-900 ${isShown ? `cap-shown shadow-[inset_3px_0_0_#623D38] ${compact ? "bg-[#F7F3F0] dark:bg-neutral-900" : ""}` : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className={`${serif} cap-title cap-row block ${compact ? "!text-[25px]" : "text-[34px]"} !leading-[1.05] text-[#2A2523] dark:text-white`}>{item.name}</span>
                {item.price && <span className={`${priceText} cap-price mt-1 block text-[17px] dark:text-[#EFE5DD]`}>{item.price}</span>}
              </span>
              {isShown && (
                <svg width="10" height="18" viewBox="0 0 10 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="cap-arrow shrink-0 text-[#623D38] dark:text-[#EFE5DD]">
                  <path d="M1.5 1.5L8.5 9l-7 7.5" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      <div>
        {/* Stays in view beside a list that is taller than the photo. */}
        <div className="sticky top-[94px]">
          <div className={`relative ${compact ? "h-[385px]" : "h-[449px]"} overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800`}>
            {items.map((item) =>
              item.photo ? (
                <SmartImage
                  key={item.slug}
                  src={item.photo}
                  alt={item.slug === shown.slug ? `${item.name} hairstyle` : ""}
                  {...PHOTO}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${item.slug === shown.slug ? "opacity-100" : "opacity-0"}`}
                  style={{ objectPosition: item.photoPosition }}
                />
              ) : null,
            )}
          </div>
          <div className="mt-[18px] flex items-center justify-between gap-5">
            <div aria-live="polite" className="min-w-0">
              <h2 className={`${serif} cap-title cap-name ${compact ? "!text-[30px]" : "text-4xl"} !leading-[1.05] text-[#2A2523] dark:text-white`}>{shown.name}</h2>
              {shown.description && <p className="cap-text mt-[5px] text-[17px] leading-[1.4] text-[#5F5854] dark:text-neutral-300">{shown.description}</p>}
              {shown.count && (
                <p className="cap-count mt-[3px] text-[17px] font-semibold leading-[1.4] text-[#2A2523] dark:text-white">{shown.count}</p>
              )}
            </div>
            <Link
              href={shown.href}
              prefetch={true}
              className={`${focus} cap-button inline-flex h-12 shrink-0 items-center whitespace-nowrap bg-[#623D38] px-[26px] text-[17px] font-medium text-white transition-colors hover:bg-[#4F302C]`}
            >
              {shown.button}<span className="sr-only">: {shown.name}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
