import { Bodoni_Moda, Figtree } from "next/font/google";
import { pageMetadata } from "@/lib/site-metadata";
import AcademyPageClient from "./AcademyPageClient";

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata = pageMetadata(
  "Braiding Classes in San Antonio",
  "Learn to braid in small, hands-on classes at our San Antonio salon. First classes begin February 2027. Join the waitlist.",
  "/academy",
  "/academy/teal.jpg",
);

export default function AcademyPage() {
  return (
    <div className={`${bodoni.variable} ${figtree.variable}`}>
      <AcademyPageClient />
    </div>
  );
}
