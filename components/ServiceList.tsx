"use client";

import { useState } from "react";
import Link from "next/link";
import SmartImage from "@/components/SmartImage";
import { focus, priceText, serif, softButton } from "@/lib/booking-styles";

export interface ServiceCard {
  slug: string;
  name: string;
  description: string;
  photo: string | null;
  photoPosition: string;
  price: string | null;
  styles: number;
}

const stylesLabel = (count: number) => (count === 1 ? "1 style" : `${count} styles`);

/** "From $90 • 7 styles". On the narrowest phones the count goes on its own line. */
function PriceAndStyles({ price, styles }: Pick<ServiceCard, "price" | "styles">) {
  return (
    <>
      {price && <span className={`${priceText} whitespace-nowrap dark:text-[#EFE5DD]`}>{price}</span>}
      {price && styles > 0 && " "}
      {styles > 0 && (
        <span className="block whitespace-nowrap min-[350px]:inline">
          {price && <span className="hidden min-[350px]:inline">• </span>}
          {stylesLabel(styles)}
        </span>
      )}
    </>
  );
}

/** Phones, tablets and touch screens: every service with its own photo, each row a link. */
function ServiceRows({ services }: { services: ServiceCard[] }) {
  return (
    <div data-testid="service-rows" className="mx-auto max-w-[760px] pointer-wide:hidden">
      {services.map((service, index) => (
        <article
          key={service.slug}
          className="relative flex items-center gap-3.5 border-t border-[#E6E2DF] py-2.5 first:border-t-0 dark:border-neutral-800 sm:gap-5 sm:py-5"
        >
          <div className="h-[84px] w-[72px] shrink-0 overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800 sm:h-[120px] sm:w-[104px]">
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
            <h2 className={`${serif} text-[25px] !leading-[1.05] text-[#2A2523] dark:text-white sm:text-[30px]`}>{service.name}</h2>
            <p className="mt-1 hidden text-base leading-[1.4] text-[#5F5854] dark:text-neutral-300 sm:block">{service.description}</p>
            <p className="mt-1.5 text-[15px] text-[#5F5854] dark:text-neutral-300 min-[390px]:text-base sm:text-[17px]">
              <PriceAndStyles price={service.price} styles={service.styles} />
            </p>
          </div>
          {/* The ::after covers the whole row, so the photo and text are clickable too. */}
          <Link href={`/booking/${service.slug}`} prefetch={true} className={`${softButton} shrink-0 after:absolute after:inset-0`}>
            Select <span className="sr-only">{service.name}</span>
          </Link>
        </article>
      ))}
    </div>
  );
}

/** Computers with a mouse: clicking a name shows its photo, and one button goes to its styles. */
function ServicePicker({ services }: { services: ServiceCard[] }) {
  const [shownSlug, setShownSlug] = useState(services[0].slug);
  const shown = services.find((service) => service.slug === shownSlug) ?? services[0];

  return (
    <div
      data-testid="service-picker"
      className="mx-auto hidden max-w-[1080px] grid-cols-[minmax(0,1fr)_46%] gap-[60px] pointer-wide:grid"
    >
      <div role="group" aria-label="Services" className="divide-y divide-[#E6E2DF] dark:divide-neutral-800">
        {services.map((service) => {
          const isShown = service.slug === shown.slug;
          return (
            <button
              key={service.slug}
              type="button"
              aria-pressed={isShown}
              onClick={() => setShownSlug(service.slug)}
              className={`${focus} flex h-20 w-full cursor-pointer items-center gap-5 px-[18px] text-left transition-colors hover:bg-[#F7F3F0] dark:hover:bg-neutral-900 ${isShown ? "shadow-[inset_3px_0_0_#6B4433]" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className={`${serif} block text-[34px] !leading-[1.05] text-[#2A2523] dark:text-white`}>{service.name}</span>
                {service.price && <span className={`${priceText} mt-1 block text-[17px] dark:text-[#EFE5DD]`}>{service.price}</span>}
              </span>
              {isShown && (
                <svg width="10" height="18" viewBox="0 0 10 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0 text-[#6B4433] dark:text-[#EFE5DD]">
                  <path d="M1.5 1.5L8.5 9l-7 7.5" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col">
        <div className="relative min-h-[440px] flex-1 overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800">
          {services.map((service) =>
            service.photo ? (
              <SmartImage
                key={service.slug}
                src={service.photo}
                alt={service.slug === shown.slug ? `${service.name} hairstyle` : ""}
                width={600}
                height={800}
                sizes="500px"
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${service.slug === shown.slug ? "opacity-100" : "opacity-0"}`}
                style={{ objectPosition: service.photoPosition }}
              />
            ) : null,
          )}
        </div>
        <div className="mt-[18px] flex items-center justify-between gap-5">
          <div aria-live="polite" className="min-w-0">
            <h2 className={`${serif} text-4xl !leading-[1.05] text-[#2A2523] dark:text-white`}>{shown.name}</h2>
            <p className="mt-[5px] text-[17px] leading-[1.4] text-[#5F5854] dark:text-neutral-300">{shown.description}</p>
            {shown.styles > 0 && (
              <p className="mt-[3px] text-[17px] font-semibold leading-[1.4] text-[#2A2523] dark:text-white">{stylesLabel(shown.styles)}</p>
            )}
          </div>
          <Link
            href={`/booking/${shown.slug}`}
            prefetch={true}
            className={`${focus} inline-flex h-12 shrink-0 items-center whitespace-nowrap bg-[#6B4433] px-[26px] text-[17px] font-medium text-white transition-colors hover:bg-[#573628]`}
          >
            See styles <span className="sr-only">for {shown.name}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ServiceList({ services }: { services: ServiceCard[] }) {
  if (services.length === 0) return null;

  return (
    <>
      <ServiceRows services={services} />
      <ServicePicker services={services} />
    </>
  );
}
