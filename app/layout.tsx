import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Playfair_Display, Montserrat } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import "@/components/capitals.css";
import { Providers } from "./providers";
import Chatbot from "@/components/Chatbot";
import { displayFonts } from "@/components/displayFonts";

// Fonts with preload off are only used lower on a page, so they do not hold up its first photo.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  preload: false,
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://ahbraiding.com"),
  title: {
    default: "AH Braiding | Professional Hair Braiding in San Antonio",
    template: "%s | AH Braiding",
  },
  description:
    "Explore signature protective styles and request a professional braiding appointment with AH Braiding in San Antonio, Texas.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "AH Braiding | The Art of Elegant Braiding",
    description:
      "Explore signature protective styles and book with AH Braiding in San Antonio, Texas.",
    url: "/",
    siteName: "AH Braiding",
    type: "website",
    images: [
      {
        url: "/social/ah-braiding-cover.jpg",
        width: 1200,
        height: 630,
        alt: "A client wearing silver braids styled by AH Braiding",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AH Braiding | The Art of Elegant Braiding",
    description: "Professional protective styling in San Antonio, Texas.",
    images: ["/social/ah-braiding-cover.jpg"],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-PGS2M2HQXM"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-PGS2M2HQXM');
          `}
        </Script>
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} ${montserrat.variable} ${displayFonts} antialiased bg-[#F6F5F1]`}
      >
        <Providers>
          {children}
          <Chatbot />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
