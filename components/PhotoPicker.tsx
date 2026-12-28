"use client";

import { useState } from "react";
import Link from "next/link";
import SmartImage from "@/components/SmartImage";
import { focus, priceText, serif } from "@/lib/booking-styles";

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

/** Computers with a mouse: clicking a name shows its photo, and one button opens it. */
export default function PhotoPicker({ label, items, testId }: { label: string; items: PickerItem[]; testId: string }) {
  const [shownSlug, setShownSlug] = useState(items[0].slug);
  const shown = items.find((item) => item.slug === shownSlug) ?? items[0];

  return (
    <div
      data-testid={testId}
      className="mx-auto hidden max-w-[1080px] grid-cols-[minmax(0,1fr)_46%] gap-[60px] pointer-wide:grid"
    >
      <div role="group" aria-label={label} className="divide-y divide-[#E6E2DF] dark:divide-neutral-800">
        {items.map((item) => {
          const isShown = item.slug === shown.slug;
          return (
            <button
              key={item.slug}
              type="button"
              aria-pressed={isShown}
              onClick={() => setShownSlug(item.slug)}
              className={`${focus} flex h-20 w-full cursor-pointer items-center gap-5 px-[18px] text-left transition-colors hover:bg-[#F7F3F0] dark:hover:bg-neutral-900 ${isShown ? "cap-shown shadow-[inset_3px_0_0_#623D38]" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className={`${serif} cap-title cap-row block text-[34px] !leading-[1.05] text-[#2A2523] dark:text-white`}>{item.name}</span>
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
          <div className="relative h-[449px] overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800">
            {items.map((item) =>
              item.photo ? (
                <SmartImage
                  key={item.slug}
                  src={item.photo}
                  alt={item.slug === shown.slug ? `${item.name} hairstyle` : ""}
                  width={600}
                  height={800}
                  sizes="500px"
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${item.slug === shown.slug ? "opacity-100" : "opacity-0"}`}
                  style={{ objectPosition: item.photoPosition }}
                />
              ) : null,
            )}
          </div>
          <div className="mt-[18px] flex items-center justify-between gap-5">
            <div aria-live="polite" className="min-w-0">
              <h2 className={`${serif} cap-title cap-name text-4xl !leading-[1.05] text-[#2A2523] dark:text-white`}>{shown.name}</h2>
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
