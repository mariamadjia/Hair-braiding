"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cormorant_Garamond } from "next/font/google";
import { displayFonts } from "./displayFonts";

// Phones keep this lettering for the name.
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: "600", variable: "--font-brand" });

// Larger screens show Pricing as a button instead of a link.
const LINKS = [
  { href: "/", label: "Home" },
  { href: "/gallery", label: "Gallery" },
  { href: "/services", label: "Services" },
  { href: "/academy", label: "Academy" },
  { href: "/contact", label: "Contact" },
];

const MOBILE_LINKS = [
  { href: "/", label: "Home" },
  { href: "/gallery", label: "Gallery" },
  { href: "/services", label: "Services" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
  { href: "/academy", label: "Academy" },
];

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#623D38]";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      {/* Other pages line up with this height (62px, 70px from md): see pricing.module.css. */}
      <header className={`${cormorant.variable} ${displayFonts} sticky top-0 z-50 bg-[#F6F5F1] text-[#2C1810] border-b border-[#2C1810]/15`}>
        <div className="flex h-[62px] items-center justify-between pl-5 pr-3 md:h-[70px] md:px-8 lg:px-12">

          {/* Brand */}
          <Link
            href="/"
            className={`${FOCUS} whitespace-nowrap font-[family-name:var(--font-brand)] text-[27px] font-semibold leading-none tracking-[-0.01em] md:font-[family-name:var(--font-forum)] md:text-[24px] md:font-normal md:uppercase md:tracking-[0.04em] lg:text-[28px]`}
          >
            AH Braiding
          </Link>

          <div className="flex items-center gap-2 md:gap-4 lg:gap-[30px]">
            {/* Desktop navigation */}
            <nav aria-label="Main" className="hidden items-center gap-4 font-[family-name:var(--font-dm-mono)] text-[12px] uppercase tracking-[0.08em] md:flex lg:gap-[30px] lg:text-[13px]">
              {LINKS.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={`${FOCUS} border-b-2 border-transparent py-2 transition-colors hover:border-[#2C1810]/40 aria-[current=page]:border-[#2C1810]`}
                >
                  {label}
                </Link>
              ))}
            </nav>

            <Link
              href="/pricing"
              aria-current={pathname === "/pricing" ? "page" : undefined}
              className={`${FOCUS} hidden h-11 items-center justify-center whitespace-nowrap bg-[#2C1810] px-[18px] font-[family-name:var(--font-dm-mono)] text-[12px] font-medium uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#4A2C24] md:inline-flex lg:px-6 lg:text-[13px]`}
            >
              Pricing
            </Link>

            {/* Hamburger */}
            <button
              onClick={() => setOpen(!open)}
              className="flex h-11 w-11 md:hidden flex-col items-center justify-center gap-[5px] focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={open}
              aria-controls="mobile-navigation"
            >
              <span className="block h-[2px] w-6 bg-[#2C1810]"></span>
              <span className="block h-[2px] w-6 bg-[#2C1810]"></span>
              <span className="block h-[2px] w-6 bg-[#2C1810]"></span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu */}
      {open && (
        <div id="mobile-navigation" className="fixed inset-x-0 top-[62px] z-40 bg-[#F6F5F1] text-[#2C1810] shadow-xl md:hidden">
          <nav aria-label="Main" className="flex flex-col px-5 pb-6 pt-2 text-[18px] font-medium">
            {MOBILE_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                onClick={() => setOpen(false)}
                className="border-b border-[#2C1810]/15 py-3.5 focus-visible:outline-2 aria-[current=page]:text-[#623D38] aria-[current=page]:underline aria-[current=page]:underline-offset-[6px]"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}
