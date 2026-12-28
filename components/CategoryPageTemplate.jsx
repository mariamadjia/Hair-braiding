'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Navbar from '@/components/Navbar';

export default function CategoryPageTemplate({ 
  categoryName, 
  categorySlug, 
  subcategories, 
  description = 'Choose a style' 
}) {
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const style = params.get('style');
    if (style) {
      const category = subcategories.find((cat) => cat.slug === style);
      if (category) openModal(category, 0);
    }
  }, [subcategories]);

  const openModal = (category, imageIndex = 0) => {
    setSelectedCategory(category);
    setCurrentImageIndex(imageIndex);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedCategory(null);
    setCurrentImageIndex(0);
  };

  const handlePrevImage = () => {
    if (selectedCategory) {
      setCurrentImageIndex((prev) => 
        prev === 0 ? selectedCategory.images.length - 1 : prev - 1
      );
    }
  };

  const handleNextImage = () => {
    if (selectedCategory) {
      setCurrentImageIndex((prev) => 
        prev === selectedCategory.images.length - 1 ? 0 : prev + 1
      );
    }
  };

  useEffect(() => {
    if (!isModalOpen) return;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeModal();
      if (event.key === 'ArrowLeft') handlePrevImage();
      if (event.key === 'ArrowRight') handleNextImage();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, selectedCategory]);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-[#F6F5F1]">
        <div className="container mx-auto px-5 pb-14 pt-2.5 md:px-8 md:pb-[72px] md:pt-5 lg:px-12">
          <button
            type="button"
            onClick={() => router.push('/gallery')}
            className="flex min-h-11 items-center gap-2 text-base text-[#4D4540] transition-colors hover:text-[#2C1810]"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back to gallery</span>
          </button>

          <div className="mb-6 mt-1.5 text-center md:mb-9 md:mt-2">
            <h1 className="mb-2 font-[family-name:var(--font-playfair)] text-[36px] font-normal leading-[1.15] tracking-[-0.01em] text-[#2C1810] md:mb-2.5 md:text-[46px]">
              {categoryName}
            </h1>
            <p className="text-base text-[#5F5854] md:text-[17px]">{description}</p>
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
                  onClick={() => openModal(category, 0)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    openModal(category, 0);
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
                      <span className="text-base font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        Click to view
                      </span>
                    </div>
                  </div>
                </div>

                <h2 className="my-2.5 text-balance text-[15px] font-semibold uppercase leading-tight tracking-[0.06em] text-[#2C1810] md:mb-3 md:mt-3.5 md:text-[17px] md:tracking-[0.12em]">
                  {category.name}
                </h2>
                <button
                  type="button"
                  onClick={() => router.push(`/booking/${categorySlug}/${category.slug}`)}
                  aria-label={`Book ${category.name}`}
                  className="mx-auto mt-auto min-h-11 whitespace-nowrap bg-[#2C1810] px-4 text-base font-semibold text-white transition-colors hover:bg-[#4A2C1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810] md:px-[22px]"
                >
                  Book now
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Modal for Image Viewing */}
        {isModalOpen && selectedCategory && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-5 lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-label={`${selectedCategory.name} photo viewer`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
            <div className="relative my-auto w-full max-w-md overflow-hidden rounded-xl bg-[#F6F5F1] lg:grid lg:max-w-7xl lg:rounded-[5px] lg:border lg:border-[#D4BDAA] lg:bg-[#F8F1E8] lg:shadow-[0_30px_90px_rgba(0,0,0,0.45)] lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
              <button onClick={closeModal} className="absolute right-8 top-8 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-[#F6F5F1]/95 text-[#161616] transition-colors hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#2C1810] lg:right-6 lg:top-6 lg:h-11 lg:w-11 lg:border lg:border-[#B8754E] lg:bg-[#FBF6EF]/95 lg:text-[#2C1810] lg:hover:bg-white lg:focus:ring-[#B8754E] lg:focus:ring-offset-2" aria-label="Close gallery viewer">
                <X size={18} />
              </button>

              <div className="border-b border-[#D8D5CF] px-6 pb-5 pt-6 pr-16 lg:hidden">
                <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#6B6864]">{categoryName} Styles</p>
                <h2 className="mt-3 font-serif text-[30px] leading-[1.05] tracking-[-0.02em] text-[#2C1810] sm:text-[32px]">
                  {selectedCategory.name}
                </h2>
              </div>

              <div className="border-b border-[#D8D5CF] p-5 pb-0 lg:border-b-0 lg:border-r lg:border-[#E3D4C8] lg:p-8">
                <div className="relative mx-auto aspect-[3/4] w-[78%] overflow-hidden bg-[#E8E5DF] lg:mx-0 lg:aspect-[5/4] lg:w-full lg:rounded-[3px] lg:bg-[#E8DED4]">
                  <img src={selectedCategory.images[currentImageIndex]} alt={`${selectedCategory.name} ${currentImageIndex + 1}`} className="h-full w-full object-cover lg:object-contain" />

                  {selectedCategory.images.length > 1 && (
                    <>
                      <button onClick={handlePrevImage} className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#F6F5F1]/90 text-[#161616] transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#2C1810] lg:left-5 lg:h-11 lg:w-11 lg:border lg:border-[#B8754E] lg:bg-[#FBF6EF]/90 lg:text-[#B0633E] lg:hover:bg-white" aria-label="Previous image">
                        <ChevronLeft size={20} />
                      </button>
                      <button onClick={handleNextImage} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#F6F5F1]/90 text-[#161616] transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#2C1810] lg:right-5 lg:h-11 lg:w-11 lg:border lg:border-[#B8754E] lg:bg-[#FBF6EF]/90 lg:text-[#B0633E] lg:hover:bg-white" aria-label="Next image">
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex min-h-20 items-center gap-3 py-4 lg:mt-4 lg:min-h-16 lg:justify-between lg:gap-4 lg:py-0">
                  <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 py-1 lg:justify-center">
                    {selectedCategory.images.length > 1 && selectedCategory.images.map((image, index) => (
                        <button
                          key={index}
                          onClick={() => setCurrentImageIndex(index)}
                          className={`relative h-16 w-14 flex-shrink-0 overflow-hidden rounded-[3px] transition lg:h-20 lg:w-[72px] ${
                            index === currentImageIndex
                              ? 'ring-1 ring-[#2C1810] ring-offset-2 ring-offset-[#F6F5F1] lg:ring-2 lg:ring-[#B8754E] lg:ring-offset-[#F8F1E8]'
                              : 'opacity-65 hover:opacity-100'
                          }`}
                          aria-label={`View image ${index + 1} of ${selectedCategory.images.length}`}
                          aria-current={index === currentImageIndex ? 'true' : undefined}
                        >
                          <img src={image} alt={`${selectedCategory.name} thumbnail ${index + 1}`} className="h-full w-full object-cover" />
                        </button>
                    ))}
                  </div>
                  <p className="flex-shrink-0 pr-1 text-sm tracking-[0.08em] text-[#6B6864]">
                    <span className="lg:font-semibold lg:text-[#B0633E]">{String(currentImageIndex + 1).padStart(2, '0')}</span>
                    {' / '}
                    {String(selectedCategory.images.length).padStart(2, '0')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col px-5 pb-5 pt-6 lg:hidden">
                <button onClick={() => router.push(`/booking/${categorySlug}/${selectedCategory.slug}`)} className="mx-auto min-h-12 w-full max-w-[240px] bg-[#2C1810] px-8 text-[10px] font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-[#45271B] focus:outline-none focus:ring-2 focus:ring-[#2C1810] focus:ring-offset-2">
                  Book This Style
                </button>
              </div>

              <div className="hidden min-h-0 flex-col justify-center px-12 py-16 lg:flex">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B0633E]">{categoryName} Styles</p>
                <h2 className="mt-6 max-w-md font-serif text-6xl leading-[0.98] tracking-[-0.03em] text-[#2C1810]">
                  {selectedCategory.name}
                </h2>
                <span aria-hidden="true" className="mt-8 h-0.5 w-14 bg-[#B8754E]" />

                <p className="mt-16 text-sm tracking-[0.08em] text-[#5E4D44]">
                  <span className="font-semibold text-[#B0633E]">{String(currentImageIndex + 1).padStart(2, '0')}</span>
                  {' / '}
                  {String(selectedCategory.images.length).padStart(2, '0')}
                </p>
                <button onClick={() => router.push(`/booking/${categorySlug}/${selectedCategory.slug}`)} className="mt-6 min-h-14 w-full max-w-xs bg-[#2C1810] px-8 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-[#45271B] focus:outline-none focus:ring-2 focus:ring-[#B8754E] focus:ring-offset-2">
                  Book This Style
                </button>
                <button type="button" onClick={closeModal} className="mt-7 w-fit border-b border-[#B8754E] pb-1 text-sm text-[#4E3A31] transition-colors hover:text-[#B0633E]">
                  Back to {categoryName} Gallery
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
