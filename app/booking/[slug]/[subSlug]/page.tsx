import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import { notFound } from "next/navigation";
import { readBookingSubcategory } from "@/lib/categories-store";
import { fullStyleName, styleTitle } from "@/lib/style-rows";
import { toProxyUrl } from "@/lib/utils/image";
import StructuredData from "@/components/StructuredData";
import { subcategoryStructuredData } from "@/lib/booking-structured-data";
import SubcategoryPageClient from "./SubcategoryPageClient";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = { params: Promise<{ slug: string; subSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug, subSlug } = await params;
    const { category, subcategory } = await readBookingSubcategory(slug, subSlug);

    if (!category || !subcategory) {
        return { title: "Braiding service not found | AH Braiding" };
    }

    const categoryName = styleTitle(category.name).replace(/\s+styles?$/i, "");
    const styleName = styleTitle(subcategory.name);
    const title = `${fullStyleName(subcategory.name, categoryName)} | AH Braiding`;
    const description = subcategory.summary?.trim()
        || `View ${styleName} options, sizes, lengths, and prices. Book your ${styleName} appointment with AH Braiding in San Antonio.`;
    const path = `/booking/${encodeURIComponent(slug)}/${encodeURIComponent(subSlug)}`;
    const sourceImage = subcategory.images?.[0]
        || subcategory.galleryImages?.[0]?.imageUrl
        || subcategory.image;
    const image = sourceImage ? toProxyUrl(sourceImage) : "/social/ah-braiding-cover.jpg";

    return {
        title: { absolute: title },
        description,
        alternates: { canonical: path },
        openGraph: {
            title,
            description,
            url: path,
            siteName: "AH Braiding",
            type: "website",
            images: [{ url: image, alt: `${styleName} by AH Braiding` }],
        },
        twitter: {
            card: "summary_large_image",
            title,
            description,
            images: [image],
        },
    };
}

type Search = Record<string, string | string[] | undefined>;

export default async function BookingSubcategoryPage({ params, searchParams }: Props & { searchParams: Promise<Search> }) {
    const { slug, subSlug } = await params;
    const search = await searchParams;
    const chosen = (key: string) => typeof search[key] === "string" ? search[key] : undefined;
    const { category, subcategory } = await readBookingSubcategory(slug, subSlug);
    if (!category || !subcategory) notFound();
    return <><StructuredData data={subcategoryStructuredData(category, subcategory)} /><div className={`${cormorant.variable} ${figtree.variable}`}><SubcategoryPageClient category={category} subcategory={subcategory} choice={{ service: chosen("service"), option: chosen("option"), length: chosen("length") }} /></div></>;
}
