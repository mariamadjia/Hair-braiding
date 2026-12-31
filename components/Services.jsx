import HelpLine from "@/components/HelpLine";
import ServiceList from "@/components/ServiceList";
import { serif, softButton } from "@/lib/booking-styles";
import { API_BASE_URL } from "@/lib/config/api";
import { serviceDescription, serviceItems, serviceName, startingPrice } from "@/lib/service-cards";
import { toProxyUrl } from "@/lib/utils/image";

// Keeps the hair in frame when a tall photo is cropped.
const PHOTO_POSITION = {
  "box-braids": "50% 18%",
  "miracle-knots": "50% 10%",
  twists: "50% 20%",
  conrows: "50% 55%",
  locs: "50% 10%",
  crochets: "50% 35%",
  men: "50% 6%",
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

function serviceCard(category, booking) {
  const photo = category.flippingImages?.[0] || category.fallbackImages?.[0] || category.image;

  return {
    slug: category.slug,
    name: serviceName(category.name),
    description: serviceDescription(category.slug, category.serviceDescription),
    photo: photo ? toProxyUrl(photo) : null,
    photoPosition: PHOTO_POSITION[category.slug] ?? "50% 15%",
    price: booking ? startingPrice(serviceItems(booking)) : null,
    styles: booking?.subcategories?.length ?? 0,
  };
}

/** @param {{ bookingCategories?: import("@/lib/booking-types").BookingCategory[] }} props */
export default async function Services({ bookingCategories = [] }) {
  const categories = await getServiceCategories();
  const bookingBySlug = new Map(bookingCategories.map((category) => [category.slug, category]));

  return (
    <div className="capitals bg-white font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums dark:bg-neutral-950 dark:text-white">
      <header className="px-4 pb-3.5 pt-7 text-center sm:px-8 sm:pb-8 sm:pt-16 pointer-wide:!pb-6 pointer-wide:!pt-8">
        <h1 className={`${serif} cap-title text-[38px] leading-[1.05] sm:text-[52px] lg:text-[64px] pointer-wide:!text-[48px]`}>Signature Services</h1>
        <p className="cap-text mt-1 text-base text-[#5F5854] dark:text-neutral-300 sm:mt-3.5 sm:text-[19px] pointer-wide:!mt-2.5">
          <span className="pointer-wide:hidden">Choose a style to begin.</span>
          <span className="hidden pointer-wide:inline">Choose a service to see styles and prices.</span>
        </p>
      </header>

      <section id="services" aria-label="Services" className="mx-auto w-full max-w-[1144px] px-4 sm:px-8">
        {categories?.length ? (
          <ServiceList services={categories.map((category) => serviceCard(category, bookingBySlug.get(category.slug)))} />
        ) : (
          <div className="border border-[#E6E2DF] px-5 py-12 text-center dark:border-neutral-700">
            <p className="text-lg">{categories ? "No services are available right now." : "We couldn’t load our services."}</p>
            <p className="mb-6 mt-2 text-[#5F5854] dark:text-neutral-300">Please try again in a moment, or contact us to book.</p>
            {/* A plain link reloads the page from the server. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/services" className={`${softButton} cap-button`}>Try again</a>
          </div>
        )}
      </section>

      <HelpLine />
    </div>
  );
}
