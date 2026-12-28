import "./globals.css"
import Navbar from "@/components/Navbar"
import Services from "@/components/Services"
import HeroWrapper from "@/components/HeroWrapper"
import Welcome from "@/components/Welcome"
import Gallery from "@/components/Gallery"
import BraidBook from "@/components/braid-book/BraidBook"
import ReviewSpotlight from "@/components/ReviewSpotlight"
import FooterWrapper from "@/components/FooterWrapper"
import StructuredData from "@/components/StructuredData"
import { bookingPrices } from "@/lib/braid-book"
import { readBookingData } from "@/lib/categories-store"
import { readInitialHeroImages } from "@/lib/hero-images"
import { salonStructuredData } from "@/lib/structured-data"

export default async function Home() {
  const [bookingData, heroImages] = await Promise.all([
    readBookingData({ revalidateSeconds: 300 }),
    readInitialHeroImages(),
  ]);
  const prices = bookingPrices(bookingData);

  return (
    <>
      <StructuredData data={salonStructuredData} />
      <Navbar />
      {/* <Services /> */}
      <HeroWrapper initialImages={heroImages} />
      <Welcome />
      <Gallery />
      <BraidBook prices={prices} />
      <ReviewSpotlight />
      <FooterWrapper />
    </>
  );
}
