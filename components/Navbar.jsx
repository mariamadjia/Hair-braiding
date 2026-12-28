"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cormorant_Garamond } from "next/font/google";

const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: "600" });

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/gallery", label: "Gallery" },
  { href: "/services", label: "Services" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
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
      <header className="sticky top-0 z-50 bg-[#F6F5F1] text-[#2C1810] border-b border-[#2C1810]/15">
        <div className="flex h-[62px] items-center justify-between pl-5 pr-3 md:h-[70px] md:px-8 lg:px-12">

          {/* Brand */}
          <Link
            href="/"
            className={`${cormorant.className} ${FOCUS} whitespace-nowrap text-[27px] leading-none tracking-[-0.01em] lg:text-[32px]`}
          >
            AH Braiding
          </Link>

          <div className="flex items-center gap-2 md:gap-5 lg:gap-[34px]">
            {/* Desktop navigation */}
            <nav aria-label="Main" className="hidden items-center gap-5 text-[15px] font-medium md:flex lg:gap-[34px] lg:text-base">
              {LINKS.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={`${FOCUS} border-b-2 border-transparent py-2 transition-colors hover:border-[#623D38]/40 aria-[current=page]:border-[#623D38]`}
                >
                  {label}
                </Link>
              ))}
            </nav>

            {/* Phones show Pricing here; larger screens show Book now */}
            <Link
              href="/pricing"
              onClick={() => setOpen(false)}
              className={`${FOCUS} inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-[#623D38] px-2.5 text-[15px] min-[360px]:px-4 font-medium text-[#623D38] transition-colors hover:bg-[#623D38] hover:text-white md:hidden`}
            >
              <span className="font-serif text-base leading-none" aria-hidden="true">$</span>
              Pricing
            </Link>
            <Link
              href="/services"
              className={`${FOCUS} hidden h-11 items-center justify-center whitespace-nowrap bg-[#623D38] px-[18px] text-[15px] font-medium text-white transition-colors hover:bg-[#4F302C] md:inline-flex lg:px-6 lg:text-base`}
            >
              Book now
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
            {LINKS.map(({ href, label }) => (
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
