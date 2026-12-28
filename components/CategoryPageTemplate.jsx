'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import Navbar from '@/components/Navbar';
import StylePhotoViewer, { useStyleDetails } from '@/components/StylePhotoViewer';

export default function CategoryPageTemplate({ 
  categoryName, 
  categorySlug, 
  subcategories, 
  description = 'Choose a style' 
}) {
  const router = useRouter();
  const [openStyle, setOpenStyle] = useState(null);
  const details = useStyleDetails();

  const openPhotos = (style) => { if (style.images.length > 0) setOpenStyle(style); };

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('style');
    const style = slug && subcategories.find((item) => item.slug === slug);
    if (style) openPhotos(style);
  }, [subcategories]);

  return (
    <>
      <Navbar />
      <div className="capitals min-h-screen bg-[#F6F5F1]">
        <div className="container mx-auto px-5 pb-14 pt-2.5 md:px-8 md:pb-[72px] md:pt-5 lg:px-12">
          <button
            type="button"
            onClick={() => router.push('/gallery')}
            className="cap-link flex min-h-11 items-center gap-2 text-base text-[#4D4540] transition-colors hover:text-[#2C1810]"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back to gallery</span>
          </button>

          <div className="mb-6 mt-1.5 text-center md:mb-9 md:mt-2">
            <h1 className="cap-title mb-2 font-[family-name:var(--font-playfair)] text-[36px] font-normal leading-[1.15] tracking-[-0.01em] text-[#2C1810] md:mb-2.5 md:text-[46px]">
              {categoryName}
            </h1>
            <p className="cap-text text-base text-[#5F5854] md:text-[17px]">{description}</p>
          </div>

          {/* A short last row sits in the middle */}
          <div className="mx-auto flex max-w-5xl flex-wrap justify-center gap-x-3 gap-y-[26px] md:gap-x-6 md:gap-y-9">
            {subcategories.map((category) => (
              <div
                key={category.slug}
                className="group flex w-[calc((100%-12px)/2)] flex-col text-center md:w-[calc((100%-24px)/2)] lg:w-[calc((100%-48px)/3)]"
              >
                <div
                  className="cursor-pointer border border-[#2C1810] p-1.5 transition-colors group-hover:border-[#6B4433] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810] md:p-[11px]"
                  role="button"
                  tabIndex={0}
                  aria-label={`View ${category.name}`}
                  onClick={() => openPhotos(category)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    openPhotos(category);
                  }}
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-[#E6E2DF]">
                    <img
                      src={category.image}
                      alt={category.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {/* Hover Overlay */}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-all duration-300 group-hover:bg-black/40">
                      <span className="cap-link text-base font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        Click to view
                      </span>
                    </div>
                  </div>
                </div>

                <h2 className="cap-label my-2.5 text-balance text-[15px] font-semibold uppercase leading-tight tracking-[0.06em] text-[#2C1810] md:mb-3 md:mt-3.5 md:text-[17px] md:tracking-[0.12em]">
                  {category.name}
                </h2>
                <button
                  type="button"
                  onClick={() => router.push(`/booking/${categorySlug}/${category.slug}`)}
                  aria-label={`Book ${category.name}`}
                  className="cap-button mx-auto mt-auto min-h-11 whitespace-nowrap bg-[#2C1810] px-4 text-base font-semibold text-white transition-colors hover:bg-[#4A2C1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810] md:px-[22px]"
                >
                  Book now
                </button>
              </div>
            ))}
          </div>
        </div>

        {openStyle && (
          <StylePhotoViewer
            key={openStyle.slug}
            name={openStyle.name}
            groupName={categoryName}
            images={openStyle.images}
            details={details?.[`${categorySlug}/${openStyle.slug}`]}
            loadingDetails={!details}
            bookingLink={`/booking/${categorySlug}/${openStyle.slug}`}
            backLabel={`Back to ${categoryName}`}
            onClose={() => setOpenStyle(null)}
          />
        )}
      </div>
    </>
  );
}
