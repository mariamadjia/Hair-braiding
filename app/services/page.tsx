import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import Navbar from "@/components/Navbar";
import Services from "@/components/Services";
import FooterWrapper from "@/components/FooterWrapper";
import StructuredData from "@/components/StructuredData";
import { readBookingData } from "@/lib/categories-store";
import { salonId } from "@/lib/structured-data";
import { pageMetadata } from "@/lib/site-metadata";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = pageMetadata(
    "Book Your Braiding Appointment",
    "Explore AH Braiding services, choose your style, and book your next braiding appointment in San Antonio, Texas.",
    "/services",
    "/social/services-cover.jpg",
);

export default async function ServicesPage() {
    const categories = await readBookingData({ revalidateSeconds: 300 });
    const servicesStructuredData = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: "https://ahbraiding.com/" },
                    { "@type": "ListItem", position: 2, name: "Services", item: "https://ahbraiding.com/services" },
                ],
            },
            {
                "@type": "ItemList",
                name: "AH Braiding services",
                itemListElement: categories.map((category, index) => ({
                    "@type": "ListItem",
                    position: index + 1,
                    item: {
                        "@type": "Service",
                        name: category.name,
                        description: category.serviceDescription || category.summary || `${category.name} services at AH Braiding.`,
                        url: `https://ahbraiding.com/booking/${encodeURIComponent(category.slug)}`,
                        provider: { "@id": salonId },
                        areaServed: { "@type": "City", name: "San Antonio" },
                    },
                })),
            },
        ],
    };
    return (
        <>
            <StructuredData data={servicesStructuredData} />
            <Navbar />
            <main className={`${cormorant.variable} ${figtree.variable}`}>
                <Services bookingCategories={categories} />
            </main>
            <FooterWrapper />
        </>
    );
}
