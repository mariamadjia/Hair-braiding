import type { BookingCategory, BookingItem, BookingSubcategory } from "@/lib/booking-types";
import { itemPrices } from "@/lib/pricing-ranges";
import { salonId } from "@/lib/structured-data";
import { fullStyleName, styleTitle } from "@/lib/style-rows";

const baseUrl = "https://ahbraiding.com";

function aggregateOffer(items: BookingItem[]) {
  const prices = items.flatMap(itemPrices);
  if (!prices.length) return undefined;
  return {
    "@type": "AggregateOffer",
    priceCurrency: "USD",
    lowPrice: Math.min(...prices),
    highPrice: Math.max(...prices),
    offerCount: new Set(prices).size,
  };
}

function service(name: string, description: string, url: string, items: BookingItem[]) {
  return {
    "@type": "Service",
    name,
    description,
    url,
    provider: { "@id": salonId },
    areaServed: { "@type": "City", name: "San Antonio" },
    ...(aggregateOffer(items) ? { offers: aggregateOffer(items) } : {}),
  };
}

export function categoryStructuredData(category: BookingCategory) {
  const categoryUrl = `${baseUrl}/booking/${encodeURIComponent(category.slug)}`;
  const categoryName = styleTitle(category.name).replace(/\s+styles?$/i, "");
  const styles = (category.subcategories ?? []).map(style => ({
    "@type": "ListItem",
    position: 0,
    item: service(
      styleTitle(style.name),
      style.summary || `${fullStyleName(style.name, categoryName)} at AH Braiding.`,
      `${categoryUrl}/${encodeURIComponent(style.slug)}`,
      style.items ?? [],
    ),
  }));
  const directServices = (category.items ?? []).map(item => ({
    "@type": "ListItem",
    position: 0,
    item: service(styleTitle(item.name), item.description || `${styleTitle(item.name)} at AH Braiding.`, categoryUrl, [item]),
  }));
  const entries = [...styles, ...directServices].map((entry, index) => ({ ...entry, position: index + 1 }));

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
          { "@type": "ListItem", position: 2, name: "Services", item: `${baseUrl}/services` },
          { "@type": "ListItem", position: 3, name: categoryName, item: categoryUrl },
        ],
      },
      { "@type": "ItemList", name: `${categoryName} styles`, itemListElement: entries },
    ],
  };
}

export function subcategoryStructuredData(category: BookingCategory, style: BookingSubcategory) {
  const categoryUrl = `${baseUrl}/booking/${encodeURIComponent(category.slug)}`;
  const styleUrl = `${categoryUrl}/${encodeURIComponent(style.slug)}`;
  const categoryName = styleTitle(category.name).replace(/\s+styles?$/i, "");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
          { "@type": "ListItem", position: 2, name: "Services", item: `${baseUrl}/services` },
          { "@type": "ListItem", position: 3, name: categoryName, item: categoryUrl },
          { "@type": "ListItem", position: 4, name: styleTitle(style.name), item: styleUrl },
        ],
      },
      service(
        fullStyleName(style.name, categoryName),
        style.summary || `View ${styleTitle(style.name)} sizes, lengths, and prices at AH Braiding.`,
        styleUrl,
        style.items ?? [],
      ),
    ],
  };
}
