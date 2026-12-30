"use client";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";

// Temporarily leave the hero empty when no API/preview images are available.
const DEFAULT_HERO_IMAGES = [];

const normalizeHeroImages = (images) => images.map((image) =>
  typeof image === "string"
    ? { imageUrl: image, focalPosition: "center" }
    : { imageUrl: image.imageUrl, focalPosition: image.focalPosition || "center" }
);

export default function Hero({ videoSrc, useVideo, previewImages = /** @type {any} */ (null), initialImages = /** @type {any[]} */ (DEFAULT_HERO_IMAGES), editButton = /** @type {any} */ (null) }) {
  const [images, setImages] = useState(normalizeHeroImages(previewImages || initialImages));
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setVideoReady(false);
  }, [videoSrc]);

  useEffect(() => {
    if (previewImages) {
      setImages(normalizeHeroImages(previewImages.length > 0 ? previewImages : DEFAULT_HERO_IMAGES));
      setCurrentImageIndex(0);
      return;
    }
    // The page already carries the photos so the first one loads right away.
    // Ask again for changes made in admin since; keep what is shown if that fails.
    fetch('/api/hero-images')
      .then(res => res.json())
      .then(data => {
        if (data.images && data.images.length > 0) {
          // "filesystem" means the backend did not answer: these are only stand-ins.
          if (data.source === "filesystem" && initialImages.length > 0) return;
          const latest = normalizeHeroImages(data.images);
          if (JSON.stringify(latest) !== JSON.stringify(normalizeHeroImages(initialImages))) {
            setImages(latest);
            setCurrentImageIndex(0);
          }
        }
      })
      .catch(err => {
        console.error('Hero images are unavailable.', err);
      });
  }, [previewImages, initialImages]);

  useEffect(() => {
    if (images.length === 0 || reduceMotion) return;
    
    const interval = setInterval(() => {
      setCurrentImageIndex((prevIndex) => (prevIndex + 1) % images.length);
    }, 4000); // Change image every 4 seconds

    return () => clearInterval(interval);
  }, [images.length, reduceMotion]);

  return (
    <section className="flex flex-col md:flex-row md:min-h-[85vh] relative">
      {/* Mobile & Desktop Layout */}
      <div className="flex flex-col md:flex-1 md:grid md:grid-cols-2">
        {/* Text Content */}
        <div className="flex items-center justify-center bg-[#F6F5F1] px-6 pb-6 pt-28 md:bg-[#FBF9F6] md:px-8 md:py-12 lg:px-14">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: "easeOut" }}
            className="w-full max-w-lg text-center md:max-w-[680px]"
          >
            {/* Headline */}
            <div className="mb-2 md:mb-0">
              <h1 className="mx-auto max-w-[310px] font-[family-name:var(--font-forum)] text-[26px] font-normal uppercase leading-[1.1] tracking-[0.03em] text-[#2C1810] sm:max-w-[360px] sm:text-[32px] md:hidden">
                A premium braiding experience in San Antonio, Texas.
              </h1>
              {/* Sized to the column so "Elegant Braiding" always stays on one line. */}
              <h1 className="hidden whitespace-nowrap font-[family-name:var(--font-forum)] font-normal uppercase leading-[1.08] tracking-[0.03em] text-[#2C1810] md:block md:text-[calc((50vw_-_64px)/8.9)] lg:text-[clamp(44px,4vw,80px)]">
                The Art of <br />
                Elegant Braiding
              </h1>
            </div>

            {/* City and CTA - Desktop only. The button matches Pricing in the navigation bar. */}
            <div className="mt-8 hidden font-[family-name:var(--font-dm-mono)] md:block">
              <p className="text-[14px] uppercase leading-[1.4] tracking-[0.1em] text-[#2C1810]">San Antonio, Texas</p>
              <Link
                href="/services"
                className="mt-7 inline-flex h-11 items-center justify-center whitespace-nowrap bg-[#2C1810] px-[18px] text-[12px] font-medium uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#4A2C24] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810] lg:px-6 lg:text-[13px]"
              >
                Book an appointment
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Media Section - Video or Image Carousel */}
        <div className="relative h-[400px] sm:h-[500px] md:flex-1 md:h-auto bg-[#F6F5F1] md:p-0 overflow-hidden">
          {useVideo && videoSrc ? (
            /* Background Video */
            <>
              {images[0] && (
                <Image
                  src={images[0].imageUrl}
                  alt=""
                  fill
                  priority
                  fetchPriority="high"
                  sizes="(max-width: 767px) calc(100vw - 48px), 50vw"
                  className={`object-cover transition-opacity duration-300 ${
                    videoReady ? "opacity-0" : "opacity-100"
                  }`}
                  style={{ objectPosition: `center ${images[0].focalPosition}` }}
                />
              )}
              <video
                src={videoSrc}
                autoPlay={!reduceMotion}
                loop
                muted
                playsInline
                preload="metadata"
                onCanPlay={() => setVideoReady(true)}
                onError={() => setVideoReady(false)}
                className={`relative w-full h-full max-w-md mx-auto object-cover transition-opacity duration-300 md:absolute md:inset-0 md:max-w-none ${
                  videoReady ? "opacity-100" : "opacity-0"
                }`}
              />
            </>
          ) : images.length > 0 ? (
            /* Image Carousel */
            <>
              <AnimatePresence initial={false} mode="sync">
                <motion.div
                  key={currentImageIndex}
                  className="absolute inset-x-[14%] inset-y-0 mx-auto md:inset-0 md:max-w-none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.35 }}
                >
                  <Image
                    src={images[currentImageIndex].imageUrl}
                    alt={`AH Braiding portfolio style ${currentImageIndex + 1}`}
                    fill
                    priority={currentImageIndex === 0}
                    fetchPriority={currentImageIndex === 0 ? "high" : "auto"}
                    sizes="(max-width: 767px) calc(100vw - 48px), 50vw"
                    className="object-cover"
                    style={{ objectPosition: `center ${images[currentImageIndex].focalPosition}` }}
                  />
                </motion.div>
              </AnimatePresence>
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-neutral-500 text-sm">Loading...</p>
            </div>
          )}
          {editButton && <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center md:bottom-auto md:right-4 md:top-4 md:justify-end">{editButton}</div>}
        </div>
      </div>
      
      {/* CTA - Mobile only (below image) */}
      <div className="md:hidden bg-[#F6F5F1] flex items-center justify-center pb-20 pt-10">
        <Link
          href="/services"
          className="inline-flex min-h-[52px] items-center justify-center bg-[#623D38] px-[30px] font-[family-name:var(--font-dm-mono)] text-[14px] font-medium uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#4F302C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#623D38]"
        >
          Book an appointment
        </Link>
      </div>
      
      {/* Vertical separator line in the middle */}
      <div className="hidden md:block absolute left-1/2 top-0 bottom-0 w-px overflow-hidden">
        <motion.div
          className="w-full h-full bg-[#2C1810] origin-top"
          initial={reduceMotion ? false : { scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
        />
      </div>
      
      {/* Horizontal separator line at the bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-[#2C1810]"></div>
    </section>
  );
}
