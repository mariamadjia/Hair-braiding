import "./globals.css"
import Navbar from "@/components/Navbar"
import Services from "@/components/Services"
import HeroWrapper from "@/components/HeroWrapper"
import Welcome from "@/components/Welcome"
import Gallery from "@/components/Gallery"
import FlipBook from "@/components/FlipBook3D"
import ReviewSpotlight from "@/components/ReviewSpotlight"
import FooterWrapper from "@/components/FooterWrapper"
import StructuredData from "@/components/StructuredData"
import { salonStructuredData } from "@/lib/structured-data"

export default function Home() {
  return (
    <>
      <StructuredData data={salonStructuredData} />
      <Navbar />
      {/* <Services /> */}
      <HeroWrapper />
      <Welcome />
      <Gallery />
      <FlipBook />
      <ReviewSpotlight />
      <FooterWrapper />
    </>
  );
}
