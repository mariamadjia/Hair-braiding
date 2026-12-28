import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import Link from "next/link";
import FooterWrapper from "@/components/FooterWrapper";
import Navbar from "@/components/Navbar";
import { serif, softButton, textLink } from "@/lib/booking-styles";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
    title: "Page not found",
    robots: { index: false, follow: true },
};

export default function NotFound() {
    return (
        <>
            <Navbar />
            <main className={`${cormorant.variable} ${figtree.variable} flex min-h-[60vh] flex-col items-center justify-center bg-white px-6 py-20 text-center font-[family-name:var(--font-figtree)] text-[#2A2523]`}>
                <h1 className={`${serif} text-balance text-[38px] leading-[1.05] sm:text-[52px]`}>We can’t find that page</h1>
                <p className="mb-7 mt-3 max-w-lg text-balance text-lg text-[#5F5854]">It may have moved, or the link may have a small mistake.</p>
                <Link href="/services" className={softButton}>See our services</Link>
                <Link href="/" className={`${textLink} mt-3`}>Go to the homepage</Link>
            </main>
            <FooterWrapper />
        </>
    );
}
