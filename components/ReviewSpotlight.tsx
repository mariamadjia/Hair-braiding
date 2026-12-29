"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// The salon's own listing on Google Maps.
const PLACE_ID = "ChIJ19g_tkGLXIYRex2wz3nvtMo";
const allReviewsUrl = `https://search.google.com/local/reviews?placeid=${PLACE_ID}&hl=en`;
// Opens only what this client wrote about the salon, not their reviews of other businesses.
const reviewUrl = (reviewerId: string) =>
  `https://www.google.com/maps/contrib/${reviewerId}/place/${PLACE_ID}?hl=en`;

const reviews = [
  {
    quote:
      "Excellent service... very easy to book and very helpful with the style I wanted. This was my second visit. The first time I was able to pull my braids up the same day-- no pain, not too tight. This time I got crochet boho braids. I’m very pleased with both and will be back",
    name: "Kim Ervin",
    source: "Google Review",
    reviewerId: "115070349485538825094",
  },
  {
    quote:
      "First time here and I was impressed! Professional and kind from start to finish. They had me in and out in just 3 hours!! I’ve never had knotless braids done that quickly. My hair turned out great, the price was reasonable, and the hair was included. I’ll definitely be back and will update my review after future visits!",
    name: "Ruta SD",
    source: "Google Review",
    reviewerId: "104076181694074372514",
  },
  {
    quote:
      "Had a wonderful experience getting my hair braided today. Got knotless braids. I am tender headed but even with two people braiding they never pulled or braided too tight. The. style was exactly what I wanted. I am so pleased.",
    name: "Jowanna Tillman",
    source: "Google Review",
    reviewerId: "115077777759240822689",
  },
  {
    quote:
      "Miriam and her staff are the sweetest, most talented braiders. From beginning to end, the process was smooth, the salon was clean, and service was prompt and professional. I’m very happy and will definitely be back!!! Thank you!!!",
    name: "Jess Conrad",
    source: "Google Review",
    reviewerId: "106924192576058337013",
  },
  {
    quote:
      "I have been going to AH braiding for the last 2 years and can honestly say they are the best! Miriam and her team are very professional and create any braided style to perfection. As per pictures bellow, I have gone so long as to keep my braids in for (3 months) and they still looked great!",
    name: "Zelnita Williams",
    source: "Google Review",
    reviewerId: "106334529932890913163",
  },
];

const arrowButton =
  "flex h-12 w-12 items-center justify-center border border-[#CFC9C5] text-[#2C1810] transition-colors hover:border-[#2C1810] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810] disabled:cursor-default disabled:opacity-35 disabled:hover:border-[#CFC9C5]";

export default function ReviewSpotlight() {
  const trackRef = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const updateArrows = () => {
    const track = trackRef.current;
    if (!track) return;
    setAtStart(track.scrollLeft <= 2);
    setAtEnd(track.scrollLeft + track.clientWidth >= track.scrollWidth - 2);
  };

  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, []);

  const move = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const [first, second] = Array.from(track.children) as HTMLElement[];
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: direction * (second.offsetLeft - first.offsetLeft),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  return (
    <section aria-labelledby="client-reviews-title" className="bg-white py-12 md:py-20">
      <div className="flex items-end justify-between gap-6 px-6 md:px-8 lg:px-12">
        <h2
          id="client-reviews-title"
          className="font-[family-name:var(--font-forum)] text-[28px] font-normal uppercase leading-[1.1] tracking-[0.03em] text-neutral-900 md:text-[38px]"
        >
          What clients say
        </h2>
        <div className="hidden gap-3 md:flex">
          <button type="button" onClick={() => move(-1)} disabled={atStart} aria-label="Previous reviews" className={arrowButton}>
            <ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => move(1)} disabled={atEnd} aria-label="More reviews" className={arrowButton}>
            <ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul
        ref={trackRef}
        onScroll={updateArrows}
        className="relative mt-6 flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto px-6 [scrollbar-width:none] md:mt-9 md:scroll-px-8 md:gap-4 md:px-8 lg:scroll-px-12 lg:px-12 [&::-webkit-scrollbar]:hidden"
      >
        {reviews.map((review) => (
          <li key={review.name} className="flex w-[300px] max-w-[82vw] flex-none snap-start md:w-[420px]">
            <figure className="flex w-full flex-col bg-[#F7F2EE] px-[22px] py-6 md:p-8">
              <span role="img" aria-label="5 out of 5 stars" className="text-[16px] tracking-[0.12em] text-[#6B4433]">
                ★★★★★
              </span>
              <blockquote className="mb-6 mt-3 font-[family-name:var(--font-forum)] text-[18px] font-normal leading-[1.45] tracking-[0.01em] text-neutral-900 md:text-[20px]">
                {review.quote}
              </blockquote>
              <figcaption className="mt-auto flex flex-wrap items-baseline gap-x-4 gap-y-1 font-[family-name:var(--font-dm-mono)] text-[12px] uppercase tracking-[0.08em] md:text-[13px]">
                <span className="font-medium text-[#2C1810]">{review.name}</span>
                <a
                  href={reviewUrl(review.reviewerId)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Read ${review.name}’s review on Google Maps`}
                  className="text-[#5F5854] underline underline-offset-4 transition-opacity hover:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810]"
                >
                  {review.source}
                </a>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>

      <div className="mt-9 px-6 text-center md:mt-12">
        <a
          href={allReviewsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block border-b border-[#2C1810] pb-1 font-[family-name:var(--font-dm-mono)] text-[13px] font-medium uppercase tracking-[0.08em] text-[#2C1810] transition-opacity hover:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Read all Google reviews
        </a>
      </div>
    </section>
  );
}
