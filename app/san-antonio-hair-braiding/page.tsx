import Link from "next/link";
import { ArrowRight, Clock3, MapPin, Phone } from "lucide-react";
import Navbar from "@/components/Navbar";
import FooterWrapper from "@/components/FooterWrapper";
import StructuredData from "@/components/StructuredData";
import { readBookingData } from "@/lib/categories-store";
import { pageMetadata } from "@/lib/site-metadata";
import { salonStructuredData } from "@/lib/structured-data";

export const revalidate = 300;

export const metadata = pageMetadata(
  "Hair Braiding Salon in San Antonio",
  "Visit AH Braiding in San Antonio for knotless braids, box braids, twists, cornrows, locs, crochet styles, and professional protective styling.",
  "/san-antonio-hair-braiding",
);

const hours = [
  ["Monday–Saturday", "9:00 AM–7:00 PM"],
  ["Sunday", "10:00 AM–5:00 PM"],
];

export default async function SanAntonioHairBraidingPage() {
  const categories = await readBookingData({ revalidateSeconds: 300 });
  const pageStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Hair Braiding Salon in San Antonio",
    url: "https://ahbraiding.com/san-antonio-hair-braiding",
    description: "Location, hours, braiding services, and booking information for AH Braiding in San Antonio.",
    about: { "@id": "https://ahbraiding.com/#salon" },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://ahbraiding.com/" },
        { "@type": "ListItem", position: 2, name: "San Antonio Hair Braiding", item: "https://ahbraiding.com/san-antonio-hair-braiding" },
      ],
    },
  };

  return <>
    <StructuredData data={salonStructuredData} />
    <StructuredData data={pageStructuredData} />
    <Navbar />
    <main className="bg-[#f8f2ea] text-[#2c1810]">
      <section className="border-b border-[#dfc9b8] px-5 py-16 text-center sm:px-8 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[.3em] text-[#a45d39]">San Antonio, Texas</p>
        <h1 className="mx-auto mt-4 max-w-4xl font-serif text-5xl leading-tight sm:text-7xl">Professional hair braiding in San Antonio</h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-[#6f625a] sm:text-lg">Choose a protective style, review current pricing by size and length, and request an appointment at our San Antonio studio.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/services" className="inline-flex min-h-12 items-center gap-2 bg-[#2c1810] px-6 text-sm font-semibold text-white">Explore services <ArrowRight className="h-4 w-4"/></Link><Link href="/pricing" className="inline-flex min-h-12 items-center border border-[#9f6a4e] px-6 text-sm font-semibold">View prices</Link></div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 py-12 sm:px-8 lg:grid-cols-3 lg:py-16">
        <article className="border border-[#dfc9b8] bg-[#fffdf9] p-6"><MapPin className="h-6 w-6 text-[#a45d39]"/><h2 className="mt-4 font-serif text-2xl">Visit the studio</h2><address className="mt-3 not-italic leading-7 text-[#675a53]">1305 SW Loop 410, Unit 203<br/>San Antonio, TX 78227</address><a href="https://maps.google.com/?q=1305+SW+Loop+410,+Unit+203,+San+Antonio,+TX+78227" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-semibold text-[#934d2c] underline underline-offset-4">Open in Google Maps</a></article>
        <article className="border border-[#dfc9b8] bg-[#fffdf9] p-6"><Clock3 className="h-6 w-6 text-[#a45d39]"/><h2 className="mt-4 font-serif text-2xl">Salon hours</h2><dl className="mt-3 space-y-2 text-[#675a53]">{hours.map(([day,time])=><div key={day} className="flex justify-between gap-4"><dt>{day}</dt><dd className="text-right">{time}</dd></div>)}</dl></article>
        <article className="border border-[#dfc9b8] bg-[#fffdf9] p-6"><Phone className="h-6 w-6 text-[#a45d39]"/><h2 className="mt-4 font-serif text-2xl">Questions before booking?</h2><p className="mt-3 leading-7 text-[#675a53]">Call the studio for help choosing a service or understanding appointment details.</p><a href="tel:+12108128121" className="mt-4 inline-block font-serif text-xl text-[#934d2c]">(210) 812-8121</a></article>
      </section>

      <section className="border-y border-[#dfc9b8] bg-[#fffdf9] px-5 py-14 sm:px-8"><div className="mx-auto max-w-6xl"><p className="text-xs font-semibold uppercase tracking-[.25em] text-[#a45d39]">Braiding services</p><h2 className="mt-3 font-serif text-4xl">Find your next style</h2><p className="mt-3 max-w-2xl leading-7 text-[#675a53]">Our service menu includes protective styles with options that vary by size and length. Select a category to see available styles and current pricing.</p><div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{categories.map(category=><Link key={category.slug} href={`/booking/${category.slug}`} className="flex min-h-20 items-center justify-between border border-[#dfc9b8] bg-white px-5 font-serif text-xl transition hover:border-[#9f6a4e] hover:bg-[#fbf5ef]"><span>{category.name}</span><ArrowRight className="h-4 w-4 text-[#a45d39]"/></Link>)}</div></div></section>

      <section className="px-5 py-16 text-center sm:px-8"><h2 className="font-serif text-4xl">Ready to choose your style?</h2><p className="mx-auto mt-3 max-w-xl leading-7 text-[#675a53]">Browse the full service menu, select your size and length, then choose an available appointment time.</p><Link href="/services" className="mt-7 inline-flex min-h-12 items-center gap-2 bg-[#2c1810] px-7 text-sm font-semibold text-white">Book an appointment <ArrowRight className="h-4 w-4"/></Link></section>
    </main>
    <FooterWrapper />
  </>;
}
