"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// The salon's own listing on Google Maps.
const PLACE_ID = "ChIJ19g_tkGLXIYRex2wz3nvtMo";
const allReviewsUrl = `https://search.google.com/local/reviews?placeid=${PLACE_ID}&hl=en`;
// Opens only what this client wrote about the salon, not their reviews of other businesses.
const reviewUrl = (reviewerId: string) =>
  `https://www.google.com/maps/contrib/${reviewerId}/place/${PLACE_ID}?hl=en`;

// Each quote is a word-for-word excerpt; the Google link opens the full review.
const reviews = [
  {
    quote:
      "I am tender headed but even with two people braiding they never pulled or braided too tight.",
    name: "Jowanna Tillman",
    reviewerId: "115077777759240822689",
  },
  {
    quote:
      "They had me in and out in just 3 hours!! I’ve never had knotless braids done that quickly.",
    name: "Ruta SD",
    reviewerId: "104076181694074372514",
  },
  {
    quote:
      "Excellent service... very easy to book and very helpful with the style I wanted.",
    name: "Kim Ervin",
    reviewerId: "115070349485538825094",
  },
  {
    quote:
      "Miriam and her staff are the sweetest, most talented braiders.",
    name: "Jess Conrad",
    reviewerId: "106924192576058337013",
  },
  {
    quote:
      "I have been going to AH braiding for the last 2 years and can honestly say they are the best!",
    name: "Zelnita Williams",
    reviewerId: "106334529932890913163",
  },
];

const arrowButton =
  "flex h-12 w-12 items-center justify-center border border-[#CFC9C5] text-[#2C1810] transition-colors hover:border-[#2C1810] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810] disabled:cursor-default disabled:opacity-35 disabled:hover:border-[#CFC9C5]";

export default function ReviewSpotlight() {
  const trackRef = useRef<HTMLUListElement>(null);
  // Where the arrows are heading, so quick clicks add up instead of restarting mid-slide.
  const targetRef = useRef<number | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [current, setCurrent] = useState(0);

  const [atEnd, setAtEnd] = useState(false);

  // One review shows on phones, two on tablets and three on desktop, all of equal width.
  const slideWidth = (track: HTMLUListElement) =>
    track.firstElementChild?.getBoundingClientRect().width ?? 0;

  const updatePosition = () => {
    const track = trackRef.current;
    if (!track) return;
    const width = slideWidth(track);
    if (!width) return;
    setCurrent(Math.round(track.scrollLeft / width));
    setAtEnd(track.scrollLeft + track.clientWidth >= track.scrollWidth - 2);
  };

  useEffect(() => {
    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
      clearTimeout(settleTimer.current);
    };
  }, []);

  const handleScroll = () => {
    updatePosition();
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      targetRef.current = null;
    }, 300);
  };

  const move = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const width = slideWidth(track);
    if (!width) return;
    const last = Math.round((track.scrollWidth - track.clientWidth) / width);
    const from = targetRef.current ?? Math.round(track.scrollLeft / width);
    const target = Math.min(Math.max(from + direction, 0), last);
    targetRef.current = target;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({
      left: target * width,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  const previousButton = (
    <button type="button" onClick={() => move(-1)} disabled={current === 0} aria-label="Previous review" className={arrowButton}>
      <ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
  const nextButton = (
    <button type="button" onClick={() => move(1)} disabled={atEnd} aria-label="Next review" className={arrowButton}>
      <ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );

  return (
    <section aria-labelledby="client-reviews-title" className="bg-white px-6 py-12 md:px-8 md:py-20 lg:px-12">
      <div className="mx-auto max-w-[1040px]">
        <div className="flex items-end justify-between gap-6">
          <h2
            id="client-reviews-title"
            className="font-[family-name:var(--font-forum)] text-[28px] font-normal uppercase leading-[1.1] tracking-[0.03em] text-neutral-900 md:text-[38px]"
          >
            What clients say
          </h2>
          <div className="hidden gap-3 md:flex">
            {previousButton}
            {nextButton}
          </div>
        </div>

        <ul
          ref={trackRef}
          onScroll={handleScroll}
          className="relative -mx-1 mt-8 flex md:-mx-5 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] md:mt-14 [&::-webkit-scrollbar]:hidden"
        >
          {reviews.map((review) => (
            <li key={review.name} className="flex w-full flex-none snap-start snap-always px-1 md:w-1/2 md:px-5 lg:w-1/3">
              <figure className="flex w-full flex-col border-t border-[#CFC9C5] pb-2 pt-6 md:pt-8">
                <span role="img" aria-label="5 out of 5 stars" className="text-[16px] tracking-[0.12em] text-[#6B4433]">
                  ★★★★★
                </span>
                <blockquote className="mb-8 mt-4 font-[family-name:var(--font-forum)] text-[28px] font-normal leading-[1.3] tracking-[0.01em] text-neutral-900 md:text-[24px] md:leading-[1.35]">
                  “{review.quote}”
                </blockquote>
                <figcaption className="mt-auto flex flex-wrap items-baseline gap-x-4 gap-y-1 font-[family-name:var(--font-dm-mono)] text-[12px] uppercase tracking-[0.08em] md:text-[13px]">
                  <span className="font-medium text-[#2C1810]">{review.name}</span>
                  <a
                    href={reviewUrl(review.reviewerId)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Read ${review.name}’s full Google review`}
                    className="text-[#5F5854] underline underline-offset-4 transition-opacity hover:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810]"
                  >
                    Google Review
                  </a>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex items-center justify-between md:hidden">
          {previousButton}
          <span className="font-[family-name:var(--font-dm-mono)] text-[12px] tracking-[0.08em] text-[#5F5854]">
            {current + 1} / {reviews.length}
          </span>
          {nextButton}
        </div>

        <div className="mt-10 flex flex-col items-center gap-7 md:mt-14">
          <Link
            href="/services"
            className="inline-flex min-h-[52px] items-center justify-center bg-[#2C1810] px-[30px] font-[family-name:var(--font-dm-mono)] text-[13px] font-medium uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#4A2C24] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810]"
          >
            Book an appointment
          </Link>
          <a
            href={allReviewsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block border-b border-[#2C1810] pb-1 font-[family-name:var(--font-dm-mono)] text-[13px] font-medium uppercase tracking-[0.08em] text-[#2C1810] transition-opacity hover:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            Read all Google reviews
          </a>
        </div>
      </div>
    </section>
  );
}
