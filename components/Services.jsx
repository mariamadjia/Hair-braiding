import Link from "next/link";
import HelpLine from "@/components/HelpLine";
import SmartImage from "@/components/SmartImage";
import { API_BASE_URL } from "@/lib/config/api";
import { serviceDescription, serviceItems, serviceName, startingPrice } from "@/lib/service-cards";
import { toProxyUrl } from "@/lib/utils/image";

const serif = "font-[family-name:var(--font-cormorant)] font-medium";
const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#B07A24]";
const darkButton = `${focus} inline-flex items-center justify-center bg-[#2C1810] font-semibold text-white transition-colors hover:bg-[#4A2C1D] dark:bg-white dark:text-[#2C1810] dark:hover:bg-[#EBDCC8]`;
const lineButton = `${focus} inline-flex min-h-11 items-center justify-center whitespace-nowrap border border-[#2C1810] bg-white px-[18px] text-base font-semibold text-[#2A150D] transition-colors hover:bg-[#2C1810] hover:text-white sm:min-h-12 sm:min-w-[130px] sm:px-6 dark:border-white dark:bg-transparent dark:text-white dark:hover:bg-white dark:hover:text-[#2C1810]`;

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
  const description = serviceDescription(category.slug, category.serviceDescription);
  const price = booking ? startingPrice(serviceItems(booking)) : null;

  return (
    <article className="relative flex gap-3.5 py-3.5 sm:items-center sm:gap-8 sm:py-5">
      <div className="relative h-28 w-[84px] shrink-0 overflow-hidden bg-[#F3EADC] dark:bg-neutral-800 sm:h-[132px] sm:w-[120px]">
        {photo && (
          <SmartImage
            src={toProxyUrl(photo)}
            alt={`${name} hairstyle`}
            width={600}
            height={800}
            sizes="(max-width: 639px) 84px, 120px"
            preload={preload}
            className="h-full w-full object-cover"
            style={{ objectPosition: PHOTO_POSITION[category.slug] ?? "50% 15%" }}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-8">
        <div className="min-w-0 sm:flex-1">
          <h2 className={`${serif} text-[27px] !leading-[1.05] text-[#2A150D] dark:text-white sm:text-4xl`}>{name}</h2>
          <p className="mt-[3px] line-clamp-2 text-[15px] leading-[1.4] text-[#64483C] dark:text-neutral-300 sm:mt-2 sm:line-clamp-none sm:text-lg">{description}</p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1 sm:mt-0 sm:gap-8 sm:pt-0">
          <p className="whitespace-nowrap text-base text-[#503A30] dark:text-neutral-300 sm:text-[19px]">{price}</p>
          {/* The ::after covers the row, so the photo and text are clickable too. */}
          <Link href={`/booking/${category.slug}`} prefetch={true} className={`${lineButton} after:absolute after:inset-0`}>
            Select <span className="sr-only">{name}</span>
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
      <header className="px-4 pb-3.5 pt-7 text-center sm:px-8 sm:pb-8 sm:pt-16">
        <h1 className={`${serif} text-[38px] leading-[1.05] sm:text-[52px] lg:text-[64px]`}>Signature Services</h1>
        <p className="mt-1 text-base text-[#64483C] dark:text-neutral-300 sm:mt-3.5 sm:text-[19px]">Choose a style to begin.</p>
      </header>

      <section id="services" aria-label="Services" className="mx-auto w-full max-w-[904px] px-4 sm:px-8">
        {categories?.length ? (
          <div className="divide-y divide-[#EBDCC8] dark:divide-neutral-800">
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

      <HelpLine />
    </div>
  );
}
