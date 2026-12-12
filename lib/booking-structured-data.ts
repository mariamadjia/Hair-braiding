import type { BookingCategory, BookingItem, BookingSubcategory } from "@/lib/booking-types";
import { itemPrices } from "@/lib/pricing-ranges";
import { salonId } from "@/lib/structured-data";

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
  const categoryName = category.name.replace(/\s+styles?$/i, "").trim();
  const styles = (category.subcategories ?? []).map(style => ({
    "@type": "ListItem",
    position: 0,
    item: service(
      style.name,
      style.summary || `${style.name} ${categoryName} at AH Braiding.`,
      `${categoryUrl}/${encodeURIComponent(style.slug)}`,
      style.items ?? [],
    ),
  }));
  const directServices = (category.items ?? []).map(item => ({
    "@type": "ListItem",
    position: 0,
    item: service(item.name, item.description || `${item.name} at AH Braiding.`, categoryUrl, [item]),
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
  const categoryName = category.name.replace(/\s+styles?$/i, "").trim();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
          { "@type": "ListItem", position: 2, name: "Services", item: `${baseUrl}/services` },
          { "@type": "ListItem", position: 3, name: categoryName, item: categoryUrl },
          { "@type": "ListItem", position: 4, name: style.name, item: styleUrl },
        ],
      },
      service(
        `${style.name} ${categoryName}`,
        style.summary || `View ${style.name} sizes, lengths, and prices at AH Braiding.`,
        styleUrl,
        style.items ?? [],
      ),
    ],
  };
}
