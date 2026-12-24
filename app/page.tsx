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
import { salonStructuredData } from "@/lib/structured-data"

export default async function Home() {
  const prices = bookingPrices(await readBookingData({ revalidateSeconds: 300 }));

  return (
    <>
      <StructuredData data={salonStructuredData} />
      <Navbar />
      {/* <Services /> */}
      <HeroWrapper />
      <Welcome />
      <Gallery />
      <BraidBook prices={prices} />
      <ReviewSpotlight />
      <FooterWrapper />
    </>
  );
}
