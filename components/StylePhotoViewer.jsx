'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { toProxyUrl } from '@/lib/utils/image';

const roundButton = 'flex h-11 w-11 items-center justify-center rounded-full bg-[#F6F5F1] text-[#2C1810] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810]';

/** Loads every style's details with the page, so they are ready when a photo is opened. Null while loading. */
export function useStyleDetails() {
  const [details, setDetails] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/style-details')
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}))
      .then((data) => { if (active) setDetails(data); });
    return () => { active = false; };
  }, []);

  return details;
}

function Details({ details, loading }) {
  // Holds the space so the button doesn't move under someone's finger.
  if (loading) return <div className="h-[190px]" aria-busy="true" />;
  if (!details) return null;
  return (
    <>
      {details.description && <p className="cap-text text-[17px] leading-relaxed text-[#4D4540] lg:text-lg">{details.description}</p>}
      {details.facts.length > 0 && (
        <dl className="cap-price mt-3 text-[17px] lg:mt-4">
          {details.facts.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-4 py-[7px]">
              <dt className="text-[#5F5854]">{label}</dt>
              <dd className="text-right font-semibold text-[#2C1810]">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/** The large photo viewer, shared by the gallery and the style pages. */
export default function StylePhotoViewer({ name, groupName, images, thumbnails, altTexts, details, loadingDetails, bookingLink, backLabel, onClose }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(new Set());
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const count = images.length;
  const image = images[index];
  const move = (step) => setIndex((current) => (current + step + count) % count);

  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previousFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (count > 1 && event.key === 'ArrowLeft') setIndex((current) => (current - 1 + count) % count);
      if (count > 1 && event.key === 'ArrowRight') setIndex((current) => (current + 1) % count);
      if (event.key !== 'Tab') return;
      const buttons = [...dialogRef.current.querySelectorAll('button')].filter((button) => button.offsetParent !== null);
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
      previousFocus?.focus?.();
    };
  }, [count]);

  const bookButton = (
    <button
      type="button"
      onClick={() => router.push(bookingLink)}
      className="cap-button min-h-[54px] w-full bg-[#2C1810] px-6 text-[17px] font-semibold text-white transition-colors hover:bg-[#4A2C1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810]"
    >
      Book this style
    </button>
  );
  const title = 'cap-title font-[family-name:var(--font-playfair)] font-normal leading-[1.1] tracking-[-0.01em] text-balance text-[#2C1810]';

  return (
    // Above the chat bubble, which would otherwise cover the book button on phones.
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1B0F0A]/90 p-3 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photos`}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="relative flex max-h-full w-full max-w-lg flex-col bg-[#F6F5F1] lg:grid lg:max-w-[960px] lg:grid-cols-[55%_45%] lg:overflow-y-auto lg:pb-6 lg:pt-7">
        <button ref={closeRef} type="button" onClick={onClose} className={`${roundButton} absolute right-2 top-2.5 z-10 lg:right-4 lg:top-4`} aria-label="Close photos">
          <X size={22} />
        </button>

        <div className="px-4 pb-3 pr-14 pt-4 lg:hidden">
          <p className="cap-text text-base text-[#5F5854]">{groupName}</p>
          <h2 className={`${title} text-[32px]`}>{name}</h2>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 [scrollbar-width:thin] lg:overflow-visible lg:px-8 lg:pb-0">
          <div className="relative h-[clamp(220px,44dvh,480px)] lg:h-[clamp(280px,calc(100dvh-224px),576px)]">
            {failed.has(image) ? (
              <div className="flex h-full items-center justify-center bg-[#E6E2DF] text-base text-[#5F5854]">Image unavailable</div>
            ) : (
              <Image
                key={image}
                src={toProxyUrl(image)}
                alt={altTexts?.[index] || `${name}, photo ${index + 1}`}
                fill
                loading="eager"
                sizes="(max-width: 1023px) 100vw, 480px"
                className="object-contain"
                onError={() => setFailed((previous) => new Set(previous).add(image))}
              />
            )}
            {count > 1 && (
              <>
                <button type="button" onClick={() => move(-1)} className={`${roundButton} absolute left-2 top-1/2 -translate-y-1/2 shadow-[0_1px_5px_rgba(44,24,16,0.35)] lg:left-3`} aria-label="Previous photo">
                  <ChevronLeft size={22} />
                </button>
                <button type="button" onClick={() => move(1)} className={`${roundButton} absolute right-2 top-1/2 -translate-y-1/2 shadow-[0_1px_5px_rgba(44,24,16,0.35)] lg:right-3`} aria-label="Next photo">
                  <ChevronRight size={22} />
                </button>
              </>
            )}
          </div>

          {count > 1 && (
            <>
              <div className="mt-2 overflow-x-auto [scrollbar-width:thin]">
                <div className="mx-auto flex w-max gap-2 p-1">
                  {images.map((photo, photoIndex) => (
                    <button
                      key={photo}
                      type="button"
                      onClick={() => setIndex(photoIndex)}
                      className={`relative h-[60px] w-[50px] flex-shrink-0 overflow-hidden transition-opacity lg:h-[68px] lg:w-14 ${photoIndex === index ? 'ring-2 ring-[#2C1810] ring-offset-2 ring-offset-[#F6F5F1]' : 'opacity-65 hover:opacity-100'}`}
                      aria-label={`Show photo ${photoIndex + 1} of ${count}`}
                      aria-current={photoIndex === index ? 'true' : undefined}
                    >
                      <Image src={toProxyUrl(thumbnails?.[photoIndex] || photo)} alt="" fill sizes="56px" className="object-cover" />
                    </button>
                  ))}
                </div>
              </div>
              <p className="cap-text mt-1.5 text-center text-base text-[#5F5854]" aria-live="polite">Photo {index + 1} of {count}</p>
            </>
          )}

          <div className="mt-3.5 lg:hidden">
            <Details details={details} loading={loadingDetails} />
          </div>
        </div>

        <div className="px-4 pb-4 pt-3 shadow-[0_-4px_14px_rgba(44,24,16,0.08)] lg:hidden">{bookButton}</div>

        <div className="hidden flex-col justify-center pl-4 pr-12 lg:flex">
          <p className="cap-text pr-8 text-[17px] text-[#5F5854]">{groupName}</p>
          <h2 className={`${title} mb-4 mt-1.5 break-words text-[clamp(36px,4vw,52px)]`}>{name}</h2>
          <Details details={details} loading={loadingDetails} />
          <div className="mt-6">{bookButton}</div>
          <button type="button" onClick={onClose} className="cap-link mt-2 min-h-11 w-fit text-left text-base text-[#4D4540] underline decoration-1 underline-offset-4 transition-colors hover:text-[#2C1810]">
            {backLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
