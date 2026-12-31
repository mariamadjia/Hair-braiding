import Link from "next/link";
import PhotoPicker from "@/components/PhotoPicker";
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
      {price && <span className={`${priceText} cap-price whitespace-nowrap dark:text-[#EFE5DD]`}>{price}</span>}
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
            <h2 className={`${serif} cap-title cap-row text-[25px] !leading-[1.05] text-[#2A2523] dark:text-white sm:text-[30px]`}>{service.name}</h2>
            <p className="cap-text mt-1 hidden text-base leading-[1.4] text-[#5F5854] dark:text-neutral-300 sm:block">{service.description}</p>
            <p className="cap-price mt-1.5 text-[15px] text-[#5F5854] dark:text-neutral-300 min-[390px]:text-base sm:text-[17px]">
              <PriceAndStyles price={service.price} styles={service.styles} />
            </p>
          </div>
          {/* The ::after covers the whole row, so the photo and text are clickable too. */}
          <Link href={`/booking/${service.slug}`} prefetch={true} className={`${softButton} cap-button shrink-0 after:absolute after:inset-0`}>
            Select <span className="sr-only">{service.name}</span>
          </Link>
        </article>
      ))}
    </div>
  );
}

export default function ServiceList({ services }: { services: ServiceCard[] }) {
  if (services.length === 0) return null;

  return (
    <>
      <ServiceRows services={services} />
      <PhotoPicker
        label="Services"
        testId="service-picker"
        compact
        items={services.map(({ styles, ...service }) => ({
          ...service,
          count: styles > 0 ? stylesLabel(styles) : null,
          href: `/booking/${service.slug}`,
          button: "See styles",
        }))}
      />
    </>
  );
}
