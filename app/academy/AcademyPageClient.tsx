"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ACADEMY_BENEFITS, ACADEMY_CLASSES, type AcademyClassId } from "@/lib/academy";
import WaitlistForm from "./WaitlistForm";

const serif = "font-[family-name:var(--font-cormorant)] font-medium";
const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#D9774F]";
const container = "mx-auto max-w-[1296px]";

export default function AcademyPageClient() {
  const [classId, setClassId] = useState<AcademyClassId>("knotless");

  return (
    <div className="bg-white font-[family-name:var(--font-figtree)] text-[17px] leading-[1.55] text-[#2A150D] text-pretty lining-nums">
      <header className="px-[5%] pt-[22px]">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-7 gap-y-1.5 border-b border-[#2A150D] pb-4 text-base`}>
          <span className={`${serif} text-[28px] leading-tight tracking-[-0.01em]`}>AH Braiding Academy</span>
          <nav aria-label="Page" className="flex gap-6">
            <a href="#classes" className={`${focus} py-2.5 hover:text-[#9A4226]`}>Classes</a>
            <a href="#included" className={`${focus} py-2.5 hover:text-[#9A4226]`}>What you get</a>
            <a href="#waitlist" className={`${focus} py-2.5 underline underline-offset-[5px] hover:text-[#9A4226]`}>Waitlist</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="px-[5%] pb-[88px] pt-9">
          <div className={`${container} grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]`}>
            <div className="flex flex-col items-start">
              <h1 className={`${serif} text-[clamp(50px,5.1vw,75px)] leading-[0.98] tracking-[-0.02em]`}>
                Learn to braid <em className="max-lg:whitespace-nowrap">like a pro.</em>
              </h1>
              <p className="mb-8 mt-6 text-[19px] text-[#64483C]">Small, hands-on classes taught in our San Antonio salon.</p>
              <a href="#waitlist" className={`${focus} bg-[#9A4226] px-[30px] py-[17px] font-semibold text-white transition-colors hover:bg-[#7F351D]`}>
                Join the waitlist
              </a>
              <p className={`${serif} mt-auto pt-10 text-[27px] italic leading-[1.3]`}>First classes begin February 2027</p>
            </div>
            <div className="relative h-[680px] max-h-[125vw]">
              <Image
                src="/academy/teal.jpg"
                alt="Woman looking down, with two long teal braids over a white shirt"
                fill
                preload
                sizes="(max-width: 1023px) 90vw, 540px"
                className="object-cover object-[54%_50%]"
              />
            </div>
            <div>
              <h2 className={`${serif} mb-3.5 text-[34px] italic leading-tight`}>Four classes</h2>
              {ACADEMY_CLASSES.map((item) => (
                <a
                  key={item.id}
                  href="#waitlist"
                  onClick={() => setClassId(item.id)}
                  className={`${focus} flex justify-between gap-4 border-t border-[#EBCDBE] py-[21px] hover:text-[#9A4226]`}
                >
                  <span>
                    <span className={`${serif} block text-[26px] leading-tight`}>{item.name}</span>
                    <span className="mt-1 block text-[15px] text-[#64483C]">{item.time}</span>
                  </span>
                  <span className="text-[19px] font-semibold text-[#9A4226]">{item.price}</span>
                </a>
              ))}
              <p className="border-t border-[#EBCDBE] pt-[18px] text-[15px] text-[#64483C]">Early-bird pricing for the waitlist.</p>
            </div>
          </div>
        </section>

        <section id="classes" className="scroll-mt-4 px-[5%] pb-[104px]">
          <div className={`${container} border-t border-[#2A150D] pt-[72px]`}>
            <h2 className={`${serif} mb-11 text-[clamp(46px,5.7vw,82px)] leading-[1] tracking-[-0.02em]`}>Pick what you want to master</h2>
            <div className="grid gap-x-7 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {ACADEMY_CLASSES.map((item) => (
                <article key={item.id} className="flex flex-col">
                  <div className="relative h-[380px]">
                    <Image
                      src={item.photo}
                      alt={item.alt}
                      fill
                      sizes="(max-width: 639px) 90vw, (max-width: 1023px) 45vw, 304px"
                      className="object-cover"
                      style={{ objectPosition: item.position }}
                    />
                  </div>
                  <h3 className={`${serif} mb-2 mt-[22px] text-[31px] leading-tight`}>{item.name}</h3>
                  <p className="mb-[18px] text-[#503A30]">{item.about}</p>
                  <p className="mt-auto flex items-center justify-between border-t border-[#2A150D] pt-2">
                    <span>{item.time}, <strong className="font-semibold">{item.price}</strong></span>
                    <a
                      href="#waitlist"
                      onClick={() => setClassId(item.id)}
                      aria-label={`Join the waitlist for ${item.name}`}
                      className={`${focus} py-2.5 font-semibold underline underline-offset-[5px] hover:text-[#9A4226]`}
                    >
                      Join
                    </a>
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="included" className="scroll-mt-4 px-[5%]">
          <div className={`${container} grid items-center gap-x-[clamp(40px,6vw,88px)] gap-y-14 md:grid-cols-[1.15fr_1fr]`}>
            <div className="relative h-[440px] lg:h-[620px]">
              <Image
                src="/academy/hearts.jpg"
                alt="Teal braids with two hearts braided into the side"
                fill
                sizes="(max-width: 767px) 90vw, 650px"
                className="object-cover object-[60%_30%]"
              />
            </div>
            <div>
              <h2 className={`${serif} mb-8 text-[clamp(43px,5vw,73px)] leading-[1] tracking-[-0.02em]`}>
                Come with an idea. Leave with a skill.
              </h2>
              {ACADEMY_BENEFITS.map((item) => (
                <div key={item.title} className="border-t border-[#EBCDBE] py-5">
                  <h3 className={`${serif} text-[34px] leading-[1.25] text-[#9A4226]`}>{item.title}</h3>
                  <p>{item.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="waitlist" className="px-[5%] py-[104px]">
          <div className="mx-auto max-w-[640px]">
            <h2 className={`${serif} text-center text-[clamp(52px,7.3vw,105px)] leading-[0.98] tracking-[-0.02em]`}>Save your chair</h2>
            <p className="mx-auto mb-12 mt-5 max-w-[460px] text-center text-[19px] text-[#503A30]">
              Join the waitlist to get early-bird pricing before classes begin in February 2027.
            </p>
            <WaitlistForm classId={classId} onClassChange={setClassId} />
          </div>
        </section>
      </main>

      <footer className="bg-[#2A150D] px-[5%] pb-28 pt-10 text-[15px] text-[#FAE8DD]">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-8 gap-y-3`}>
          <span className={`${serif} text-[23px]`}>AH Braiding Academy</span>
          <span>San Antonio, Texas</span>
          <Link href="/" className="py-2 underline underline-offset-4">ahbraiding.com</Link>
        </div>
      </footer>
    </div>
  );
}
