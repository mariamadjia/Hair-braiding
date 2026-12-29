import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import Navbar from '@/components/Navbar';
import FooterWrapper from '@/components/FooterWrapper';
import { pageMetadata } from '@/lib/site-metadata';

export const metadata = pageMetadata(
  'Contact AH Braiding',
  'Call, visit, or contact AH Braiding in San Antonio for appointment questions, directions, and salon information.',
  '/contact',
  '/contact/salon-clean.png',
);

const hours = [
  ['Monday to Saturday', '9 AM – 7 PM'],
  ['Sunday', '10 AM – 5 PM'],
];

const socialLinks = [
  ['Instagram', 'https://www.instagram.com/ah_braiding'],
  ['TikTok', 'https://www.tiktok.com/@sanantoniobraidsadjias'],
  ['Facebook', 'https://www.facebook.com/adjias.braiding'],
];

const serif = 'font-[family-name:var(--font-playfair)] font-normal';
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810]';

function PhoneIcon() {
  return (
    <svg className="mt-0.5 h-5 w-5 flex-none md:h-6 md:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg className="mt-0.5 h-5 w-5 flex-none md:h-6 md:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="mt-0.5 h-5 w-5 flex-none md:h-6 md:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function Detail({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3 border-b border-[#CFC4BB] py-6 first:pt-0 md:gap-[18px]">
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className={`${serif} mb-2 text-[22px] leading-[1.2]`}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

export default function ContactPage() {
  return (
    <>
      <Navbar />

      <main className="bg-[#F6F5F1] px-5 py-9 font-[family-name:var(--font-montserrat)] text-base leading-[1.55] text-[#2C1810] sm:px-8 md:py-14 lg:px-12">
        <header className="mx-auto mb-7 max-w-4xl text-center md:mb-11">
          <h1 className={`${serif} text-balance text-4xl leading-[1.08] tracking-[-0.02em] md:text-[56px]`}>
            We’d Love to Welcome You
          </h1>
          <p className="mt-3.5 text-[#5F5049]">
            Questions, directions, or appointment details. We’re here to help.
          </p>
        </header>

        <div className="mx-auto grid max-w-[1122px] border border-[#CFC4BB] bg-[#FFFDF9] lg:grid-cols-2">
          <div className="relative h-[340px] sm:h-[460px] lg:h-auto lg:min-h-[580px]">
            <Image src="/contact/salon-clean.png" alt="Interior of AH Braiding salon in San Antonio" fill sizes="(max-width: 1023px) 95vw, 561px" className="object-cover" />
          </div>

          <div className="flex flex-col justify-center px-4 py-7 sm:p-11">
            <Detail icon={<PhoneIcon />} title="Call the Studio">
              <a href="tel:+12108128121" className={`${serif} ${focusRing} whitespace-nowrap text-[29px] leading-[1.2] lining-nums underline-offset-4 hover:underline md:text-[32px]`}>
                (210) 812-8121
              </a>
            </Detail>

            <Detail icon={<PinIcon />} title="Visit Us">
              <a href="https://maps.google.com/?q=1305+SW+Loop+410,+Unit+203,+San+Antonio,+TX+78227" target="_blank" rel="noopener noreferrer" className={`${focusRing} inline-block underline-offset-4 hover:underline`}>
                1305 SW Loop 410, Unit 203<br />
                San Antonio, TX 78227
              </a>
            </Detail>

            <Detail icon={<ClockIcon />} title="Studio Hours">
              <dl className="space-y-1.5 text-[15px] md:text-base">
                {hours.map(([days, time]) => (
                  <div key={days} className="flex justify-between gap-2">
                    <dt>{days}</dt>
                    <dd className="whitespace-nowrap">{time}</dd>
                  </div>
                ))}
              </dl>
            </Detail>

            <Link href="/services" className={`${focusRing} mt-6 block bg-[#2C1810] px-6 py-3.5 text-center font-medium text-white transition-colors hover:bg-[#4A2C1D]`}>
              Book an appointment
            </Link>
            <div className="mt-3.5 flex flex-wrap justify-center gap-x-6 font-medium" role="group" aria-label="Social media">
              {socialLinks.map(([name, href]) => (
                <a key={name} href={href} target="_blank" rel="noopener noreferrer" className={`${focusRing} py-2.5 underline underline-offset-[5px] hover:no-underline`}>{name}</a>
              ))}
            </div>
          </div>
        </div>
      </main>

      <FooterWrapper />
    </>
  );
}
