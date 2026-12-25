import Link from "next/link";
import HelpLine from "@/components/HelpLine";
import SmartImage from "@/components/SmartImage";
import { priceText, serif, softButton } from "@/lib/booking-styles";
import { API_BASE_URL } from "@/lib/config/api";
import { serviceDescription, serviceItems, serviceName, startingPrice } from "@/lib/service-cards";
import { toProxyUrl } from "@/lib/utils/image";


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

function cardDetails(category, booking) {
  return {
    photo: category.flippingImages?.[0] || category.fallbackImages?.[0] || category.image,
    name: serviceName(category.name),
    description: serviceDescription(category.slug, category.serviceDescription),
    price: booking ? startingPrice(serviceItems(booking)) : null,
    styles: booking?.subcategories?.length ?? 0,
  };
}

function ServicePhoto({ category, photo, name, sizes, preload, className }) {
  return (
    <div className={`relative shrink-0 overflow-hidden bg-[#F1EEEB] dark:bg-neutral-800 ${className}`}>
      {photo && (
        <SmartImage
          src={toProxyUrl(photo)}
          alt={`${name} hairstyle`}
          width={600}
          height={800}
          sizes={sizes}
          preload={preload}
          className="h-full w-full object-cover"
          style={{ objectPosition: PHOTO_POSITION[category.slug] ?? "50% 15%" }}
        />
      )}
    </div>
  );
}

function SelectLink({ slug, name }) {
  // The ::after covers the whole card, so the photo and text are clickable too.
  return (
    <Link href={`/booking/${slug}`} prefetch={true} className={`${softButton} shrink-0 after:absolute after:inset-0 xl:w-full`}>
      Select <span className="sr-only">{name}</span>
    </Link>
  );
}

/** A list row on phones and tablets, a card in one row of seven on computers (xl). */
function ServiceRow({ category, booking, preload }) {
  const { photo, name, description, price, styles } = cardDetails(category, booking);

  return (
    <article className="relative flex items-center gap-3.5 border-t border-[#E6E2DF] py-2.5 first:border-t-0 dark:border-neutral-800 sm:gap-5 sm:py-5 xl:w-[152px] xl:flex-col xl:items-stretch xl:gap-3 xl:border-t-0 xl:py-0">
      <ServicePhoto category={category} photo={photo} name={name} sizes="(max-width: 639px) 72px, (max-width: 1279px) 104px, 152px" preload={preload} className="h-[84px] w-[72px] sm:h-[120px] sm:w-[104px] xl:h-[190px] xl:w-full" />
      <div className="min-w-0 flex-1">
        <h2 className={`${serif} text-[25px] !leading-[1.05] text-[#2A2523] dark:text-white sm:text-[30px] xl:text-[25px]`}>{name}</h2>
        <p className="mt-1 hidden text-base leading-[1.4] text-[#5F5854] dark:text-neutral-300 sm:block xl:hidden">{description}</p>
        <p className="mt-1.5 text-[15px] text-[#5F5854] dark:text-neutral-300 min-[390px]:text-base sm:text-[17px] xl:text-[15px]">
          {price && <span className={`${priceText} whitespace-nowrap dark:text-[#EFE5DD]`}>{price}</span>}
          {price && styles > 0 && " "}
          {styles > 0 && <span className="block whitespace-nowrap min-[350px]:inline">{price && <span className="hidden min-[350px]:inline">• </span>}{styles === 1 ? "1 style" : `${styles} styles`}</span>}
        </p>
      </div>
      <SelectLink slug={category.slug} name={name} />
    </article>
  );
}

/** @param {{ bookingCategories?: import("@/lib/booking-types").BookingCategory[] }} props */
export default async function Services({ bookingCategories = [] }) {
  const categories = await getServiceCategories();
  const bookingBySlug = new Map(bookingCategories.map((category) => [category.slug, category]));

  return (
    <div className="bg-white font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums dark:bg-neutral-950 dark:text-white">
      <header className="px-4 pb-3.5 pt-7 text-center sm:px-8 sm:pb-8 sm:pt-16">
        <h1 className={`${serif} text-[38px] leading-[1.05] sm:text-[52px] lg:text-[64px]`}>Signature Services</h1>
        <p className="mt-1 text-base text-[#5F5854] dark:text-neutral-300 sm:mt-3.5 sm:text-[19px]">Choose a style to begin.</p>
      </header>

      <section id="services" aria-label="Services" className="mx-auto w-full max-w-[1248px] px-4 sm:px-8">
        {categories?.length ? (
          <div className="mx-auto max-w-[760px] xl:flex xl:max-w-none xl:flex-wrap xl:justify-center xl:gap-x-5 xl:gap-y-10">
            {categories.map((category, index) => (
              <ServiceRow key={category.id} category={category} booking={bookingBySlug.get(category.slug)} preload={index < 2} />
            ))}
          </div>
        ) : (
          <div className="border border-[#E6E2DF] px-5 py-12 text-center dark:border-neutral-700">
            <p className="text-lg">{categories ? "No services are available right now." : "We couldn’t load our services."}</p>
            <p className="mb-6 mt-2 text-[#5F5854] dark:text-neutral-300">Please try again in a moment, or contact us to book.</p>
            {/* A plain link reloads the page from the server. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/services" className={softButton}>Try again</a>
          </div>
        )}
      </section>

      <HelpLine />
    </div>
  );
}
