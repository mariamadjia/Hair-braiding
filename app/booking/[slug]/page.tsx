import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import { notFound } from "next/navigation";
import { readBookingCategory } from "@/lib/categories-store";
import { styleTitle } from "@/lib/style-rows";
import { toProxyUrl } from "@/lib/utils/image";
import StructuredData from "@/components/StructuredData";
import { categoryStructuredData } from "@/lib/booking-structured-data";
import { fetchCategoryDisplayPhotos } from "@/lib/api/categoryDisplayPhotos";
import CategoryPageClient from "./CategoryPageClient";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug } = await params;
    const category = await readBookingCategory(slug).catch(() => null);
    if (!category) return { title: "Braiding services | AH Braiding" };

    const categoryName = styleTitle(category.name).replace(/\s+styles?$/i, "");
    const title = `${categoryName} Styles | AH Braiding`;
    const description = category.summary?.trim()
        || `Explore ${categoryName} styles, prices, sizes, and lengths. Book your appointment with AH Braiding in San Antonio.`;
    const path = `/booking/${encodeURIComponent(slug)}`;
    const displayCategories = await fetchCategoryDisplayPhotos().catch(() => []);
    const displayCategory = displayCategories.find((item: { slug?: string }) => item.slug === slug);
    const sourceImage = displayCategory?.flippingImages?.find(Boolean)
        || displayCategory?.fallbackImages?.find(Boolean)
        || displayCategory?.image
        || category.flippingImages?.find(Boolean)
        || category.image
        || category.subcategories?.flatMap((style) => style.images ?? []).find(Boolean)
        || category.subcategories?.find((style) => style.image)?.image;
    const image = sourceImage ? toProxyUrl(sourceImage) : "/social/ah-braiding-cover.jpg";

    return {
        title: { absolute: title },
        description,
        alternates: { canonical: path },
        openGraph: { title, description, url: path, siteName: "AH Braiding", type: "website", images: [{ url: image, alt: `${categoryName} styles at AH Braiding` }] },
        twitter: { card: "summary_large_image", title, description, images: [image] },
    };
}

export default async function BookingCategoryPage({ params }: Props) {
    const { slug } = await params;

    let category;
    try {
        category = await readBookingCategory(slug);
    } catch {
        // Backend timeout or error — don't cache as 404, show error
        notFound();
    }

    if (!category) {
        notFound();
    }

    return <><StructuredData data={categoryStructuredData(category)} /><div className={`${cormorant.variable} ${figtree.variable}`}><CategoryPageClient category={category} /></div></>;
}
