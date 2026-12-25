"use client";

import { useState } from "react";
import Link from "next/link";
import SmartImage from "@/components/SmartImage";
import { priceText, serif, softButton } from "@/lib/booking-styles";

export interface ServiceCard {
  slug: string;
  name: string;
  description: string;
  photo: string | null;
  photoPosition: string;
  price: string | null;
  styles: number;
}

/**
 * Phones, tablets and touch screens get a list with a small photo in every row.
 * Computers with a mouse (`pointer-wide`) get the names beside one big photo that
 * follows the service being pointed at.
 */
export default function ServiceList({ services }: { services: ServiceCard[] }) {
  const [shownSlug, setShownSlug] = useState(services[0]?.slug);
  const shown = services.find((service) => service.slug === shownSlug) ?? services[0];
  if (!shown) return null;

  return (
    <div className="mx-auto max-w-[760px] pointer-wide:grid pointer-wide:max-w-[1080px] pointer-wide:grid-cols-[minmax(0,1fr)_46%] pointer-wide:gap-[60px]">
      <div>
        {services.map((service, index) => (
          <article
            key={service.slug}
            onMouseEnter={() => setShownSlug(service.slug)}
            onFocus={() => setShownSlug(service.slug)}
            className="relative flex items-center gap-3.5 border-t border-[#E6E2DF] py-2.5 first:border-t-0 dark:border-neutral-800 sm:gap-5 sm:py-5 pointer-wide:h-20 pointer-wide:py-0"
          >
            <div className="h-[84px] w-[72px] shrink-0 overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800 sm:h-[120px] sm:w-[104px] pointer-wide:hidden">
              {service.photo && (
                <SmartImage
                  src={service.photo}
                  alt={`${service.name} hairstyle`}
                  width={600}
                  height={800}
                  sizes="(max-width: 639px) 72px, 104px"
                  preload={index < 2}
                  className="h-full w-full object-cover"
                  style={{ objectPosition: service.photoPosition }}
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className={`${serif} text-[25px] !leading-[1.05] text-[#2A2523] dark:text-white sm:text-[30px] pointer-wide:text-[34px]`}>{service.name}</h2>
              <p className="mt-1 hidden text-base leading-[1.4] text-[#5F5854] dark:text-neutral-300 sm:block pointer-wide:hidden">{service.description}</p>
              <p className="mt-1.5 text-[15px] text-[#5F5854] dark:text-neutral-300 min-[390px]:text-base sm:text-[17px] pointer-wide:mt-1">
                {service.price && <span className={`${priceText} whitespace-nowrap dark:text-[#EFE5DD]`}>{service.price}</span>}
                {service.price && service.styles > 0 && " "}
                {service.styles > 0 && (
                  <span className="block whitespace-nowrap min-[350px]:inline">
                    {service.price && <span className="hidden min-[350px]:inline">• </span>}
                    {service.styles === 1 ? "1 style" : `${service.styles} styles`}
                  </span>
                )}
              </p>
            </div>
            {/* The ::after covers the whole row, so the photo and text are clickable too. */}
            <Link href={`/booking/${service.slug}`} prefetch={true} className={`${softButton} shrink-0 after:absolute after:inset-0`}>
              Select <span className="sr-only">{service.name}</span>
            </Link>
          </article>
        ))}
      </div>

      {/* Repeats the row being pointed at, so keyboards and screen readers skip it. */}
      <Link
        href={`/booking/${shown.slug}`}
        prefetch={false}
        tabIndex={-1}
        aria-hidden="true"
        data-testid="big-photo"
        className="relative hidden min-h-[480px] overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800 pointer-wide:block"
      >
        {services.map((service) =>
          service.photo ? (
            <SmartImage
              key={service.slug}
              src={service.photo}
              alt=""
              width={600}
              height={800}
              sizes="500px"
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${service.slug === shown.slug ? "opacity-100" : "opacity-0"}`}
              style={{ objectPosition: service.photoPosition }}
            />
          ) : null,
        )}
      </Link>
    </div>
  );
}
