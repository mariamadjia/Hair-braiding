import Link from "next/link";
import SmartImage from "@/components/SmartImage";
import { API_BASE_URL } from "@/lib/config/api";
import { serviceCopy, serviceName, startingPrice, styleSummary } from "@/lib/service-cards";
import { toProxyUrl } from "@/lib/utils/image";

const serif = "font-[family-name:var(--font-cormorant)] font-medium";
const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#B07A24]";
const darkButton = `${focus} inline-flex items-center justify-center bg-[#2C1810] font-semibold text-white transition-colors hover:bg-[#4A2C1D] dark:bg-white dark:text-[#2C1810] dark:hover:bg-[#EBDCC8]`;

// Keeps the hair in frame when a tall photo is cropped to the row.
const PHOTO_POSITION = {
  "box-braids": "50% 18%",
  "miracle-knots": "50% 10%",
  twists: "50% 20%",
  conrows: "50% 55%",
  locs: "50% 10%",
  crochets: "50% 35%",
  men: "50% 16%",
};

async function getServiceCategories() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/categories/gallery-cards`);
    if (!response.ok) throw new Error(`Failed to fetch service categories: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error("Error fetching service categories:", error);
    return null;
  }
}

function ServiceRow({ category, booking, preload }) {
  const photo = category.flippingImages?.[0] || category.fallbackImages?.[0] || category.image;
  const name = serviceName(category.name);
  const copy = serviceCopy(category.slug, category.serviceDescription);
  const styles = booking ? styleSummary(booking) : null;
  const price = booking ? startingPrice(booking) : null;

  return (
    <article className="group relative grid grid-cols-[104px_minmax(0,1fr)] border border-[#D9BE93] bg-white transition-colors hover:border-[#8F5E15] dark:border-neutral-700 dark:bg-neutral-900 sm:grid-cols-[200px_minmax(0,1fr)_180px] lg:grid-cols-[300px_minmax(0,1fr)_220px]">
      <div className="relative min-h-[140px] overflow-hidden bg-[#F3EADC] dark:bg-neutral-800 sm:min-h-[210px] lg:min-h-[250px]">
        {photo && (
          <SmartImage
            src={toProxyUrl(photo)}
            alt={`${name} hairstyle`}
            width={600}
            height={800}
            sizes="(max-width: 639px) 104px, (max-width: 1023px) 200px, 300px"
            preload={preload}
            className="absolute inset-0 h-full w-full object-cover object-[var(--photo)]"
            style={{ "--photo": PHOTO_POSITION[category.slug] ?? "50% 15%" }}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5 py-2.5 pl-3.5 pr-3 sm:contents">
        <div className="min-w-0 sm:flex sm:flex-col sm:justify-center sm:gap-2.5 sm:px-6 sm:py-7 lg:px-9">
          <h2 className={`${serif} text-[27px] leading-[1.05] text-[#2A150D] dark:text-white sm:text-[34px] lg:text-[42px]`}>{name}</h2>
          <p className="mt-0.5 line-clamp-3 text-sm leading-[1.35] text-[#503A30] dark:text-neutral-300 sm:hidden">{copy.short}</p>
          <p className="hidden text-pretty text-[17px] leading-normal text-[#503A30] dark:text-neutral-300 sm:block">{copy.description}</p>
          {styles && <p className="hidden text-balance text-base leading-normal text-[#8F5E15] dark:text-[#D9BE93] sm:block">{styles}</p>}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1 sm:my-7 sm:flex-col sm:items-stretch sm:justify-center sm:gap-3.5 sm:border-l sm:border-[#D9BE93] sm:px-6 sm:pt-0 dark:sm:border-neutral-700 lg:px-8">
          {price ? (
            <p className="whitespace-nowrap text-[15px] text-[#64483C] dark:text-neutral-400">
              {price.isFrom && "From "}
              <span className="text-[22px] font-semibold text-[#8F5E15] dark:text-[#D9BE93] sm:text-[28px]">{price.label}</span>
            </p>
          ) : (
            <span />
          )}
          {/* The ::after covers the row, so the photo and text are clickable too. */}
          <Link href={`/booking/${category.slug}`} prefetch={true} className={`${darkButton} min-h-11 px-[18px] text-base after:absolute after:inset-0 sm:min-h-12`}>
            Select<span className="sr-only"> {name}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

/** @param {{ bookingCategories?: import("@/lib/booking-types").BookingCategory[] }} props */
export default async function Services({ bookingCategories = [] }) {
  const categories = await getServiceCategories();
  const bookingBySlug = new Map(bookingCategories.map((category) => [category.slug, category]));

  return (
    <div className="bg-white font-[family-name:var(--font-figtree)] text-[#2A150D] lining-nums dark:bg-neutral-950 dark:text-white">
      <header className="px-4 pb-[18px] pt-[22px] text-center sm:px-8 sm:pb-11 sm:pt-[60px]">
        <h1 className={`${serif} text-[38px] leading-[1.05] sm:text-[56px] lg:text-[68px]`}>Signature Services</h1>
        <p className="mt-1 text-base text-[#64483C] dark:text-neutral-300 sm:mt-3.5 sm:text-[19px]">Choose a style to see sizes, lengths and prices.</p>
      </header>

      <section id="services" aria-label="Services" className="mx-auto w-full max-w-[1104px] px-4 pb-6 sm:px-8 sm:pb-[72px]">
        {categories?.length ? (
          <div className="flex flex-col gap-2.5 sm:gap-5">
            {categories.map((category, index) => (
              <ServiceRow key={category.id} category={category} booking={bookingBySlug.get(category.slug)} preload={index < 2} />
            ))}
          </div>
        ) : (
          <div className="border border-[#D9BE93] px-5 py-12 text-center dark:border-neutral-700">
            <p className="text-lg">{categories ? "No services are available right now." : "We couldn’t load our services."}</p>
            <p className="mb-6 mt-2 text-[#64483C] dark:text-neutral-300">Please try again in a moment, or contact us to book.</p>
            {/* A plain link reloads the page from the server. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/services" className={`${darkButton} min-h-12 px-8`}>Try again</a>
          </div>
        )}
      </section>

      <section className="bg-[#2C1810] px-4 py-6 text-white sm:px-8 sm:py-[52px]">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-x-6 gap-y-3.5">
          <div>
            <h2 className={`${serif} text-[28px] leading-[1.1] sm:text-[42px]`}>Not sure what to choose?</h2>
            <p className="mt-2 text-[17px] text-[#EBDCC8]">We&apos;re here to help you find the perfect style.</p>
          </div>
          <Link href="/contact" className={`${focus} inline-flex min-h-12 items-center justify-center bg-white px-8 font-semibold text-[#2A150D] transition-colors hover:bg-[#EBDCC8]`}>
            Contact us
          </Link>
        </div>
      </section>
    </div>
  );
}
