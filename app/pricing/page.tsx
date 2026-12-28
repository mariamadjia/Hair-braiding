import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import Link from "next/link";

import Navbar from "@/components/Navbar";
import FooterWrapper from "@/components/FooterWrapper";
import HelpLine from "@/components/HelpLine";
import { darkButton, serif } from "@/lib/booking-styles";
import type { BookingCategory, BookingItem } from "@/lib/booking-types";
import { readBookingData } from "@/lib/categories-store";
import { priceTable } from "@/lib/price-table";
import { itemPrices, priceRangeLabel } from "@/lib/pricing-ranges";
import { serviceName } from "@/lib/service-cards";
import { pageMetadata } from "@/lib/site-metadata";
import { styleTitle } from "@/lib/style-rows";
import { styleSearchText } from "@/lib/style-search";
import { toProxyUrl } from "@/lib/utils/image";
import PriceList, { type PriceSection, type PriceStyle } from "./PriceList";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

// Cache the public catalog so navigating to Pricing does not wait on Render.
// Admin service and pricing updates explicitly invalidate this page.
export const revalidate = 300;

export const metadata: Metadata = pageMetadata(
    "Hair Braiding Prices",
    "Browse current AH Braiding price ranges by service and style. Select a style to see exact size and length pricing.",
    "/pricing",
    "/social/pricing-cover.jpg",
);

// The photo is a wide strip on phones, so each crop is set to keep the top of the head in view.
const DEFAULT_PHOTO_TOP = "7%";
const PHOTO_TOP: Record<string, string> = {
    "soft": "3%", "senegalese-twists": "3%", "2-strands-twists": "3%", "islands-twists": "3%",
    "classic-box-braids": "14%", "french-curls": "14%", "invisible-locs": "14%", "mini-twist-with-human-hair": "14%",
    "bohemian": "16%", "miracle-weaves": "16%", "flip-over-conrows": "16%", "natural-hair-conrows": "16%",
    "passion-twists": "18%", "feedin-conrows": "18%", "half-half-crochet-braids": "18%", "2-stranded-twist": "18%",
    "half-half-conrows": "20%", "loose-hair": "22%", "pre-braided": "24%",
};

type StyleSource = { key: string; name: string; summary?: string; photo?: string; slug?: string; items: BookingItem[]; href: string };

function priceStyle(category: BookingCategory, source: StyleSource): PriceStyle | null {
    const price = priceRangeLabel(source.items.flatMap(itemPrices));
    if (!price) return null;
    return {
        key: source.key,
        name: styleTitle(source.name),
        photo: source.photo ? toProxyUrl(source.photo) : null,
        photoPosition: `50% ${PHOTO_TOP[source.slug ?? ""] ?? DEFAULT_PHOTO_TOP}`,
        price,
        table: priceTable(source.items),
        href: source.href,
        searchText: styleSearchText([category.name, source.name, source.summary, ...source.items.map(item => item.name)]),
    };
}

function priceSection(category: BookingCategory): PriceSection {
    const sources: StyleSource[] = [
        ...(category.subcategories ?? []).map(style => ({
            key: `style-${style.id ?? style.slug}`, slug: style.slug, name: style.name, summary: style.summary, photo: style.image || style.images?.[0],
            items: style.items ?? [], href: `/booking/${category.slug}/${style.slug}`,
        })),
        ...(category.items ?? []).map((item, index) => ({
            key: `item-${item.id ?? `${category.slug}-${index}`}`, name: item.name, summary: item.description, photo: item.image || item.images?.[0],
            items: [item], href: `/booking/${category.slug}`,
        })),
    ];
    return { slug: category.slug, name: serviceName(category.name), styles: sources.map(source => priceStyle(category, source)).filter(style => style !== null) };
}

export default async function PricingPage() {
    const categories = await readBookingData({ revalidateSeconds: 300 });
    const sections = categories.map(priceSection).filter(section => section.styles.length > 0);

    return (
        <>
            <Navbar />
            <main className={`${cormorant.variable} ${figtree.variable} min-h-screen bg-white font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums`}>
                {sections.length > 0 ? <PriceList sections={sections} /> : (
                    <section className="px-5 py-20 text-center">
                        <h1 className={`${serif} text-[42px] leading-[1.05]`}>Pricing is being updated</h1>
                        <p className="mb-6 mt-3 text-[#5F5854]">Please check again soon or contact the salon for current pricing.</p>
                        <Link href="/contact" className={`${darkButton} min-h-12 px-6`}>Contact us</Link>
                    </section>
                )}
                {sections.length > 0 && <HelpLine />}
            </main>
            <FooterWrapper />
        </>
    );
}
