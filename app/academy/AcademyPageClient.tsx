"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ACADEMY_BENEFITS, ACADEMY_CLASSES, type AcademyClassId } from "@/lib/academy";
import WaitlistForm from "./WaitlistForm";

const serif = "font-[family-name:var(--font-cormorant)] font-medium";
const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#B07A24]";
const container = "mx-auto max-w-[1296px]";
// On phones, text sits on a white card that overlaps the photo above it.
// The z-index is needed: Safari paints a reordered photo over the card without it.
const phoneCard = "max-md:relative max-md:z-[1] max-md:mx-5 max-md:-mt-[90px] max-md:border max-md:border-[#8F5E15] max-md:bg-white max-md:px-5";
const pageLinks = [
  { href: "#classes", label: "Classes" },
  { href: "#included", label: "What you get" },
  { href: "#waitlist", label: "Waitlist" },
];

export default function AcademyPageClient() {
  const [classId, setClassId] = useState<AcademyClassId>("knotless");
  const selectedClass = ACADEMY_CLASSES.find((item) => item.id === classId)!;

  return (
    <div className="bg-white font-[family-name:var(--font-figtree)] text-[17px] leading-[1.55] text-[#2A150D] text-pretty lining-nums">
      <header className="relative z-10 px-[5%] pt-[22px] max-md:border-b max-md:border-[#8F5E15] max-md:px-5 max-md:pt-3">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-7 gap-y-1.5 border-b border-[#8F5E15] pb-4 text-base max-md:border-b-0 max-md:pb-3`}>
          <span className={`${serif} text-[28px] leading-tight tracking-[-0.01em] max-md:text-[24px]`}>AH Braiding Academy</span>
          <nav aria-label="Page" className="flex gap-6 max-md:hidden">
            <a href="#classes" className={`${focus} py-2.5 hover:text-[#8F5E15]`}>Classes</a>
            <a href="#included" className={`${focus} py-2.5 hover:text-[#8F5E15]`}>What you get</a>
            <a href="#waitlist" className={`${focus} py-2.5 underline underline-offset-[5px] hover:text-[#8F5E15]`}>Waitlist</a>
          </nav>
          <details className="md:hidden">
            <summary className={`${focus} cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden`}>Menu</summary>
            <nav aria-label="Page" className="absolute inset-x-0 top-full border-y border-[#8F5E15] bg-white px-5 py-2">
              {pageLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
                  className={`${focus} block py-3 text-[18px]`}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </details>
        </div>
      </header>

      <main>
        <section className="px-[5%] pb-[88px] pt-9 max-md:px-0 max-md:pb-16 max-md:pt-0">
          <div className={`${container} grid gap-x-12 gap-y-10 max-md:gap-y-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]`}>
            <div className={`flex flex-col items-start max-md:items-stretch max-md:py-6 ${phoneCard}`}>
              <h1 className={`${serif} text-[clamp(50px,5.1vw,75px)] leading-[0.98] tracking-[-0.02em] max-md:text-[clamp(38px,12vw,56px)]`}>
                Learn to braid <em className="max-lg:whitespace-nowrap">like a pro.</em>
              </h1>
              <p className="mb-8 mt-6 text-[19px] text-[#64483C] max-md:mb-5 max-md:mt-3 max-md:text-[17px]">Small, hands-on classes taught in our San Antonio salon.</p>
              <a href="#waitlist" className={`${focus} bg-[#8F5E15] px-[30px] py-[17px] text-center font-semibold text-white transition-colors hover:bg-[#744B0E]`}>
                Join the waitlist
              </a>
              <p className={`${serif} mt-auto pt-10 text-[27px] italic leading-[1.3] max-md:hidden`}>First classes begin February 2027</p>
            </div>
            <div className="relative h-[680px] max-h-[125vw] max-md:order-first max-md:h-[clamp(300px,52svh,470px)] max-md:max-h-none">
              <Image
                src="/academy/teal.jpg"
                alt="Woman looking down, with two long teal braids over a white shirt"
                fill
                preload
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 90vw, 540px"
                className="object-cover object-[54%_50%] max-md:object-[50%_24%]"
              />
            </div>
            <div className="max-md:hidden">
              <h2 className={`${serif} mb-3.5 text-[34px] italic leading-tight`}>Four classes</h2>
              {ACADEMY_CLASSES.map((item) => (
                <a
                  key={item.id}
                  href="#waitlist"
                  onClick={() => setClassId(item.id)}
                  className={`${focus} flex justify-between gap-4 border-t border-[#8F5E15] py-[21px] hover:text-[#8F5E15]`}
                >
                  <span>
                    <span className={`${serif} block text-[26px] leading-tight`}>{item.name}</span>
                    <span className="mt-1 block text-[15px] text-[#64483C]">{item.time}</span>
                  </span>
                  <span className="text-[19px] font-semibold text-[#8F5E15]">{item.price}</span>
                </a>
              ))}
              <p className="border-t border-[#8F5E15] pt-[18px] text-[15px] text-[#64483C]">Early-bird pricing for the waitlist.</p>
            </div>
          </div>
        </section>

        <section id="classes" className="scroll-mt-4 px-[5%] pb-[104px] max-md:px-5 max-md:pb-16">
          <div className={`${container} grid items-center gap-x-[clamp(40px,6vw,88px)] gap-y-10 border-t border-[#8F5E15] pt-[72px] max-md:border-t-0 max-md:pt-0 md:grid-cols-2`}>
            <div>
              <h2 className={`${serif} text-[clamp(46px,5vw,73px)] leading-[1] tracking-[-0.02em] max-md:text-[clamp(36px,11vw,46px)]`}>Choose your class</h2>
              <p className="mb-9 mt-4 max-w-[440px] text-[#503A30] max-md:hidden">
                Start with the basics, add a signature style, or learn to run your own business.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-x-3.5 gap-y-7 md:hidden">
                {ACADEMY_CLASSES.map((item) => (
                  <a key={item.id} href="#waitlist" onClick={() => setClassId(item.id)} className={`${focus} block`}>
                    <span className="relative mb-2.5 block h-[clamp(180px,52vw,300px)]">
                      <Image src={item.photo} alt="" fill sizes="46vw" className="object-cover" style={{ objectPosition: item.position }} />
                    </span>
                    <span className={`${serif} block text-[22px] leading-tight`}>{item.name}</span>
                    <span className="block text-[15px] text-[#64483C]">{item.time}</span>
                    <span className="block font-semibold text-[#8F5E15]">{item.price}</span>
                  </a>
                ))}
              </div>
              {ACADEMY_CLASSES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === classId}
                  onClick={() => setClassId(item.id)}
                  className={`${focus} flex w-full max-md:hidden cursor-pointer items-center justify-between gap-4 border-b border-[#8F5E15] px-5 py-[18px] text-left transition-colors focus-visible:relative ${
                    item.id === classId ? "text-[#8F5E15] shadow-[inset_5px_0_0_#8F5E15]" : "hover:text-[#8F5E15]"
                  }`}
                >
                  <span>
                    <span className={`${serif} block text-[28px] leading-tight`}>{item.name}</span>
                    <span className="mt-0.5 block text-[15px]">{item.time}</span>
                  </span>
                  <span className="text-[20px] font-semibold">{item.price}</span>
                </button>
              ))}
            </div>
            <div className="border border-[#8F5E15] max-md:hidden">
              <div className="relative h-[340px] overflow-hidden lg:h-[470px]">
                {ACADEMY_CLASSES.map((item) => (
                  <Image
                    key={item.id}
                    src={item.photo}
                    alt={item.alt}
                    aria-hidden={item.id !== classId}
                    fill
                    sizes="610px"
                    className={`object-cover transition-opacity duration-300 motion-reduce:transition-none ${item.id === classId ? "" : "opacity-0"}`}
                    style={{ objectPosition: item.position }}
                  />
                ))}
              </div>
              <div className="flex flex-col items-start justify-between gap-5 p-7 lg:min-h-[168px] lg:flex-row lg:items-center lg:gap-8">
                <div aria-live="polite">
                  <h3 className={`${serif} mb-1.5 text-[31px] leading-tight`}>{selectedClass.name}</h3>
                  <p className="text-[#503A30]">{selectedClass.about}</p>
                </div>
                <a href="#waitlist" className={`${focus} shrink-0 bg-[#8F5E15] px-6 py-[15px] font-semibold text-white transition-colors hover:bg-[#744B0E]`}>
                  Save my spot
                </a>
              </div>
            </div>
          </div>
        </section>

        <section id="included" className="scroll-mt-4 px-[5%] max-md:px-0">
          <div className={`${container} grid items-center gap-x-[clamp(40px,6vw,88px)] gap-y-14 max-md:gap-y-0 md:grid-cols-[1.15fr_1fr]`}>
            <div className="relative h-[440px] max-md:h-[320px] lg:h-[620px]">
              <Image
                src="/academy/salon.jpg"
                alt="Inside the AH Braiding salon, with styling chairs and mirrors"
                fill
                sizes="(max-width: 767px) 480px, 650px"
                className="object-cover object-[22%_50%]"
              />
            </div>
            <div className={`max-md:pt-6 ${phoneCard}`}>
              <h2 className={`${serif} mb-8 text-[clamp(43px,5vw,73px)] leading-[1] tracking-[-0.02em] max-md:mb-6 max-md:text-[clamp(32px,9.6vw,43px)]`}>
                Come with an idea. Leave with a skill.
              </h2>
              {ACADEMY_BENEFITS.map((item) => (
                <div key={item.title} className="border-t border-[#8F5E15] py-5 max-md:py-3.5">
                  <h3 className={`${serif} text-[34px] leading-[1.25] text-[#8F5E15] max-md:text-[26px]`}>{item.title}</h3>
                  <p>{item.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="waitlist" className="px-[5%] py-[104px] max-md:px-5 max-md:py-16">
          <div className="mx-auto max-w-[640px]">
            <h2 className={`${serif} text-center text-[clamp(52px,7.3vw,105px)] leading-[0.98] tracking-[-0.02em]`}>Save your chair</h2>
            <p className="mx-auto mb-12 mt-5 max-w-[460px] text-center text-[19px] max-md:mb-8 max-md:mt-3 max-md:text-[17px] text-[#503A30]">
              Join the waitlist to get early-bird pricing before classes begin in February 2027.
            </p>
            <WaitlistForm classId={classId} onClassChange={setClassId} />
          </div>
        </section>
      </main>

      <footer className="border-t border-[#8F5E15] px-[5%] py-3 text-[15px]">
        {/* Everything sits left so the floating chat button never covers the link. */}
        <div className={`${container} flex flex-wrap items-center gap-x-6 sm:gap-x-10`}>
          <span className={`${serif} text-[23px] max-sm:w-full`}>AH Braiding Academy</span>
          <span>San Antonio, Texas</span>
          <Link href="/" className="py-2 underline underline-offset-4">ahbraiding.com</Link>
        </div>
      </footer>
    </div>
  );
}
