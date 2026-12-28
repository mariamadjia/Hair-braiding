'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';
import { Search, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import Navbar from '@/components/Navbar';
import FooterWrapper from '@/components/FooterWrapper';
import { serviceName } from '@/lib/service-cards';
import { styleTitle } from '@/lib/style-rows';
import { toProxyUrl } from '@/lib/utils/image';

const withPhotos = (category) => category.subcategoryData.filter((sub) => sub.images.length > 0);

const toStyleCard = (category, sub, displayOrder = category.displayOrder) => ({
  id: sub.id,
  displayOrder,
  type: 'subcategory',
  title: sub.name,
  image: sub.image,
  images: sub.images,
  thumbnailImages: sub.thumbnailImages,
  imageAltTexts: sub.imageAltTexts,
  link: `${category.link}?style=${sub.slug}`,
  bookingLink: `/booking/${category.slug}/${sub.slug}`,
  description: `${category.title} - ${sub.name}`,
  tags: category.tags,
});

const seeStylesLabel = (count) => (count > 1 ? `See ${count} styles` : 'See style');

export default function GalleryPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [expandedCategories, setExpandedCategories] = useState({});
  const [selectedSubcategories, setSelectedSubcategories] = useState([]);
  const [sortOrder, setSortOrder] = useState('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [cardImageIndexes, setCardImageIndexes] = useState({});
  const [isFlipping, setIsFlipping] = useState({});
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [filtersReady, setFiltersReady] = useState(false);
  const [failedImages, setFailedImages] = useState(new Set());
  const reduceMotion = useReducedMotion();
  const rotationTimers = useRef([]);
  const closeButtonRef = useRef(null);
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get('q') || '');
    setSelectedFilter(serviceName(params.get('category') || 'All'));
    setSelectedSubcategories(params.getAll('style'));
    setSortOrder(params.get('sort') || 'featured');
    setFiltersReady(true);
  }, []);

  // Fetch gallery images from backend
  useEffect(() => {
    const fetchGalleryData = async () => {
      try {
        setLoading(true);
        setLoadError('');
        const categoriesRes = await fetch('/api/gallery-collections?view=full');

        if (!categoriesRes.ok) {
          throw new Error("Failed to load Gallery categories");
        }

        const categoriesData = await categoriesRes.json();

        setCategories(categoriesData || []);
      } catch (error) {
        console.error('Failed to load gallery:', error);
        setCategories([]);
        setLoadError('The gallery could not be loaded. Check your connection and try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchGalleryData();
  }, [retryCount]);

  // Transform backend data into gallery format
  const galleryCategories = useMemo(() => categories.map((cat) => {
    const subcategoryData = (cat.subcategories || []).map((sub) => {
      const rawImages =
        Array.isArray(sub.images) && sub.images.length > 0
          ? sub.images
          : sub.image
            ? [sub.image]
            : [];
      const rawThumbnails =
        Array.isArray(sub.thumbnailImages) && sub.thumbnailImages.length === rawImages.length
          ? sub.thumbnailImages
          : rawImages;

      return {
        id: sub.id,
        name: styleTitle(sub.name),
        slug: sub.slug,
        displayOrder: sub.displayOrder ?? 0,
        rawImages,
        imageAltTexts: Array.isArray(sub.imageAltTexts) ? sub.imageAltTexts : rawImages.map(() => sub.name),
        image: rawImages[0] ? toProxyUrl(rawImages[0]) : "",
        images: rawImages.map(toProxyUrl),
        thumbnailImages: rawThumbnails.map(toProxyUrl),
      };
    });

    const fallbackImages = subcategoryData
      .flatMap((subcategory) => subcategory.rawImages)
      .filter(Boolean)
      .slice(0, 5);

    const rawCardImages =
      cat.flippingImages?.length > 0
        ? cat.flippingImages
        : fallbackImages;

    return {
      id: cat.id,
      displayOrder: cat.displayOrder ?? 0,
      slug: cat.slug,
      title: serviceName(cat.name),
      image: rawCardImages[0] ? toProxyUrl(rawCardImages[0]) : "",
      images: rawCardImages.map(toProxyUrl),
      link: `/${cat.slug}`,
      tags: [serviceName(cat.name)],
      subcategoryData,
    };
  }).filter((category) =>
    category.images.length > 0 ||
    category.subcategoryData.some((subcategory) => subcategory.images.length > 0)
  ), [categories]);


  const displayItems = useMemo(() => {
    const sortItems = (items) => [...items].sort((a, b) => {
      if (sortOrder === 'newest') return (b.id ?? 0) - (a.id ?? 0);
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    });

    // If subcategories are selected via checkboxes, show only those
    if (selectedSubcategories.length > 0) {
      return sortItems(selectedSubcategories.map((subcategoryId) => {
        // Parse the subcategoryId to get category and subcategory info
        const [categoryLink, queryString] = subcategoryId.split('?');
        const subcategorySlug = queryString.replace('style=', '');
        
        // Find the category
        const category = galleryCategories.find(cat => cat.link === categoryLink);
        if (!category) return null;
        
        // Find the subcategory
        const subcategory = category.subcategoryData.find(sub => sub.slug === subcategorySlug);
        if (!subcategory) return null;
        
        return toStyleCard(category, subcategory);
      }).filter(Boolean));
    }

    const matchesFilter = (cat) =>
      selectedFilter === 'All' || cat.tags.includes(selectedFilter);

    // A chosen category opens into all of its styles.
    if (!searchQuery && selectedFilter !== 'All') {
      return sortItems(galleryCategories
        .filter(matchesFilter)
        .flatMap((category) => withPhotos(category).map((sub, index) => toStyleCard(category, sub, index))));
    }

    if (!searchQuery) {
      return sortItems(galleryCategories.map((category) => ({ type: 'category', ...category })));
    }

    const searchLower = searchQuery.toLowerCase();
    const items = [];

    galleryCategories.forEach((category) => {
      if (!matchesFilter(category)) return;

      const matchesTitle =
        category.title.toLowerCase().includes(searchLower) ||
        (category.description && category.description.toLowerCase().includes(searchLower));

      if (matchesTitle) {
        items.push({ type: 'category', ...category });
        return;
      }

      // Check for matching subcategories
      const matchingSubcategories = withPhotos(category).filter((sub) =>
        sub.name.toLowerCase().includes(searchLower)
      );

      // Add each matching subcategory as its own card
      matchingSubcategories.forEach((sub) => {
        items.push(toStyleCard(category, sub));
      });
    });

    return sortItems(items);
  }, [galleryCategories, selectedSubcategories, selectedFilter, sortOrder, searchQuery]);

  // Auto-rotate images for main category cards only
  useEffect(() => {
    if (reduceMotion) return;
    const interval = setInterval(() => {
      displayItems.forEach((item) => {
        const key = item.id ?? item.link;
        // Only rotate main category cards, not subcategories
        if (item.type === 'category' && item.images && item.images.length > 1) {
          setIsFlipping(prev => ({ ...prev, [key]: true }));
          
          const changeTimer = setTimeout(() => {
            setCardImageIndexes(prev => {
              const currentIndex = Math.min(prev[key] || 0, item.images.length - 1);
              const newIndex = currentIndex === item.images.length - 1 ? 0 : currentIndex + 1;
              return { ...prev, [key]: newIndex };
            });
            
            const finishTimer = setTimeout(() => {
              setIsFlipping(prev => ({ ...prev, [key]: false }));
            }, 300);
            rotationTimers.current.push(finishTimer);
          }, 300);
          rotationTimers.current.push(changeTimer);
        }
      });
    }, 3000);

    return () => {
      clearInterval(interval);
      rotationTimers.current.forEach(clearTimeout);
      rotationTimers.current = [];
    };
  }, [displayItems, reduceMotion]);

  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (selectedFilter !== 'All') params.set('category', selectedFilter);
    if (sortOrder !== 'featured') params.set('sort', sortOrder);
    selectedSubcategories.forEach((subcategory) => params.append('style', subcategory));
    const query = params.toString();
    window.history.replaceState(null, '', query ? `/gallery?${query}` : '/gallery');
  }, [filtersReady, searchQuery, selectedFilter, sortOrder, selectedSubcategories]);

  useEffect(() => {
    if (!isModalOpen) return;
    previousFocusRef.current = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeModal();
      if (event.key === 'ArrowLeft') handlePrevImage();
      if (event.key === 'ArrowRight') handleNextImage();
      if (event.key === 'Tab') {
        const focusable = Array.from(modalRef.current?.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])') || []);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
      previousFocusRef.current?.focus?.();
    };
  }, [isModalOpen, selectedCategory]);

  const toggleCategory = (categoryTitle) => {
    setExpandedCategories(prev => ({
      ...prev,
      [categoryTitle]: !prev[categoryTitle]
    }));
  };

  const toggleSubcategory = (categoryLink, subcategorySlug) => {
    const subcategoryId = `${categoryLink}?style=${subcategorySlug}`;
    setSelectedSubcategories(prev => {
      if (prev.includes(subcategoryId)) {
        return prev.filter(id => id !== subcategoryId);
      } else {
        return [...prev, subcategoryId];
      }
    });
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedFilter('All');
    setSelectedSubcategories([]);
    setSortOrder('featured');
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedFilter !== 'All' ||
    selectedSubcategories.length > 0 ||
    sortOrder !== 'featured';

  const activeFilterCount =
    (selectedFilter !== 'All' ? 1 : 0) + selectedSubcategories.length;

  const activeFilterChips = [
    ...(selectedFilter !== 'All'
      ? [{ id: 'category', label: selectedFilter, onRemove: () => setSelectedFilter('All') }]
      : []),
    ...selectedSubcategories.map((subcategoryId) => {
      const [categoryLink, queryString = ''] = subcategoryId.split('?');
      const subcategorySlug = queryString.replace('style=', '');
      const category = galleryCategories.find((item) => item.link === categoryLink);
      const subcategory = category?.subcategoryData.find((item) => item.slug === subcategorySlug);
      return {
        id: subcategoryId,
        label: subcategory?.name || subcategorySlug,
        onRemove: () => toggleSubcategory(categoryLink, subcategorySlug),
      };
    }),
  ];

  const showingAll = selectedFilter === 'All' && selectedSubcategories.length === 0;
  const filterRow = (active) => (active ? 'bg-[#2C1810] text-white' : 'text-[#2C1810] hover:bg-[#F6F5F1]');
  const filterCount = (active) => (active ? 'text-[#E2D6CD]' : 'text-[#776A62]');

  const renderFilters = () => (
    <>
      <div className="text-center">
        <h2 className="font-[family-name:var(--font-playfair)] text-[29px] font-normal leading-tight tracking-[-0.01em] text-[#2C1810]">
          Browse Styles
        </h2>
        <div aria-hidden="true" className="mb-5 mt-1.5 flex items-center justify-center gap-2 text-[11px] text-[#6B4433]">
          <span className="h-px w-[30px] bg-[#B79D8D]" />
          <span>✦</span>
          <span className="h-px w-[30px] bg-[#B79D8D]" />
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={() => { setSelectedFilter('All'); setSelectedSubcategories([]); }}
          aria-pressed={showingAll}
          className={`flex min-h-12 w-full items-center justify-between border-t border-[#ECE5DF] px-3.5 text-left text-[15px] font-medium uppercase tracking-[0.07em] transition-colors ${filterRow(showingAll)}`}
        >
          <span>All styles</span>
          <span className={filterCount(showingAll)}>{galleryCategories.length}</span>
        </button>

        {galleryCategories.map((category) => {
          const styles = withPhotos(category);
          const isActive = selectedFilter === category.title;
          const isExpanded = Boolean(expandedCategories[category.title]);
          return (
            <div key={category.title} className="border-t border-[#ECE5DF]">
              <div className={`flex items-center transition-colors ${filterRow(isActive)}`}>
                <button
                  type="button"
                  onClick={() => { setSelectedFilter(category.title); setSelectedSubcategories([]); }}
                  aria-pressed={isActive}
                  className="flex min-h-12 flex-1 items-center justify-between gap-2 pl-3.5 pr-1.5 text-left text-[15px] font-medium uppercase tracking-[0.07em]"
                >
                  <span>{category.title}</span>
                  <span className={filterCount(isActive)}>{styles.length}</span>
                </button>
                {styles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.title)}
                    className="flex h-12 w-10 items-center justify-center"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${category.title}`}
                  >
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                )}
              </div>

              {isExpanded && (
                <div className="pb-2.5 pl-3.5 pt-1.5">
                  {styles.map((sub) => {
                    const subcategoryId = `${category.link}?style=${sub.slug}`;
                    return (
                      <label key={sub.slug} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-base leading-tight text-[#4D4540] hover:text-[#2C1810] lg:min-h-9">
                        <input
                          type="checkbox"
                          checked={selectedSubcategories.includes(subcategoryId)}
                          onChange={() => toggleSubcategory(category.link, sub.slug)}
                          className="h-[18px] w-[18px] flex-shrink-0 accent-[#2C1810]"
                        />
                        <span>{sub.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-[#ECE5DF] pt-4 text-center text-base text-[#5F5854]">
        <p>{displayItems.length} {displayItems.length === 1 ? 'style' : 'styles'} found</p>
        {hasActiveFilters && (
          <button type="button" onClick={clearFilters} className="min-h-11 font-semibold text-[#2C1810] underline underline-offset-4">
            Clear filters
          </button>
        )}
      </div>
    </>
  );

  const openModal = (item, imageIndex = 0) => {
    setSelectedCategory(item);
    setCurrentImageIndex(imageIndex);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedCategory(null);
    setCurrentImageIndex(0);
  };

  const handlePrevImage = () => {
    if (selectedCategory && selectedCategory.images) {
      setCurrentImageIndex((prev) => 
        prev === 0 ? selectedCategory.images.length - 1 : prev - 1
      );
    }
  };

  const handleNextImage = () => {
    if (selectedCategory && selectedCategory.images) {
      setCurrentImageIndex((prev) => 
        prev === selectedCategory.images.length - 1 ? 0 : prev + 1
      );
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-[#F6F5F1]">
        {/* Main Content with Sidebar and Gallery */}
        <div className="container mx-auto px-5 py-10 md:px-8 lg:px-12 lg:py-12">
          <div className="flex flex-col gap-8 lg:flex-row lg:gap-10">
            {/* Left Sidebar - Filters */}
            <aside className="hidden w-72 flex-shrink-0 lg:block">
              <div className="sticky top-[94px] max-h-[calc(100vh-118px)] overflow-y-auto [scrollbar-width:thin] border border-[#D9CCC3] bg-white px-6 pb-5 pt-7">
                {renderFilters()}
              </div>
            </aside>

            {/* Right Content - Search and Gallery */}
            <div className="min-w-0 flex-1">
              <div className="mb-6 lg:hidden">
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <label htmlFor="gallery-search-mobile" className="sr-only">Search gallery styles</label>
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6B4433]" size={18} />
                    <input
                      id="gallery-search-mobile"
                      type="text"
                      placeholder="Search a style"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      className="h-[50px] w-full border border-[#D9CCC3] bg-white pl-11 pr-3 text-base text-[#2C1810] outline-none transition-colors placeholder:text-[#6F6660] focus:border-[#2C1810]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="relative flex h-[50px] flex-shrink-0 items-center justify-center gap-2 border border-[#D9CCC3] bg-white px-4 text-base font-semibold text-[#2C1810] transition-colors hover:border-[#2C1810]"
                    aria-label={`Filter gallery${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                      <span className="absolute -right-1.5 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#2C1810] px-1 text-sm font-semibold text-white">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                <p className="sr-only" aria-live="polite">
                  {displayItems.length} {displayItems.length === 1 ? 'style' : 'styles'}
                </p>
                  {activeFilterChips.length > 0 && (
                    <div className="mt-4 flex min-w-0 gap-2 overflow-x-auto pb-1">
                      {activeFilterChips.map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={chip.onRemove}
                          className="flex h-11 flex-shrink-0 items-center gap-2 border border-[#D9CCC3] bg-white px-3 text-base text-[#2C1810]"
                          aria-label={`Remove ${chip.label} filter`}
                        >
                          <span>{chip.label}</span>
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
              </div>

              <div className="mb-7 hidden gap-4 lg:flex lg:flex-col">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="relative w-full xl:max-w-3xl">
                  <label htmlFor="gallery-search" className="sr-only">Search gallery styles</label>
                  <Search className="absolute left-[18px] top-1/2 -translate-y-1/2 text-[#6B4433]" size={19} />
                  <input
                    id="gallery-search"
                    type="text"
                    placeholder="Search a style"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-[50px] w-full border border-[#D9CCC3] bg-white pl-[50px] pr-6 text-base text-[#2C1810] outline-none transition-colors placeholder:text-[#6F6660] focus:border-[#2C1810]"
                  />
                  </div>
                  <div className="flex gap-3">
                    <label className="flex min-h-12 items-center gap-1.5 text-base text-[#5F5854]">
                      <span className="whitespace-nowrap">Sort by</span>
                      <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="min-h-11 bg-transparent font-medium text-[#2C1810] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810]">
                        <option value="featured">Featured</option>
                        <option value="newest">Newest</option>
                      </select>
                    </label>
                  </div>
                </div>

              </div>

              {/* Gallery Grid */}
              {loadError && (
                <div role="alert" className="mb-8 border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                  <p>{loadError}</p>
                  <button type="button" onClick={() => setRetryCount((count) => count + 1)} className="mt-3 min-h-11 border border-red-800 px-5 text-xs font-semibold uppercase tracking-wider">Retry</button>
                </div>
              )}
              {loading && (
                <div role="status" aria-label="Loading gallery" className="grid grid-cols-2 gap-x-3 gap-y-[26px] md:gap-x-6 md:gap-y-8 xl:grid-cols-3">
                  {[0, 1, 2, 3, 4, 5].map((item) => (
                    <div key={item} className="animate-pulse">
                      <div className="aspect-[4/5] border-2 border-neutral-200 bg-neutral-200" />
                      <div className="mx-auto mt-4 h-3 w-28 rounded bg-neutral-200" />
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-3 gap-y-[26px] md:gap-x-6 md:gap-y-8 xl:grid-cols-3">
                {displayItems.map((item) => {
                  const isStyle = item.type === 'subcategory';
                  const cardKey = item.id ?? item.link;
                  const photos = item.images || [];
                  const photo = isStyle
                    ? item.thumbnailImages?.[0] || photos[0] || item.image
                    : photos[Math.min(cardImageIndexes[cardKey] || 0, photos.length - 1)] || item.image;
                  const open = () => (isStyle ? openModal(item, 0) : router.push(item.link));

                  return (
                    <div key={`${item.type}-${item.link}`} className="group flex flex-col text-center">
                      <div
                        className="cursor-pointer border border-[#2C1810] p-1.5 transition-colors group-hover:border-[#6B4433] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2C1810] md:p-[11px]"
                        role={isStyle ? 'button' : 'link'}
                        tabIndex={0}
                        aria-label={`View ${item.title}`}
                        onClick={open}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ') return;
                          event.preventDefault();
                          open();
                        }}
                      >
                        <div className="relative aspect-[4/5] overflow-hidden bg-[#E6E2DF]" style={{ perspective: '1000px' }}>
                          <div
                            className="relative h-full w-full transition-transform duration-600"
                            style={{
                              transformStyle: 'preserve-3d',
                              transform: isFlipping[cardKey] ? 'rotateY(90deg)' : 'rotateY(0deg)',
                            }}
                          >
                            {photo && !failedImages.has(photo) ? (
                              <Image
                                src={photo}
                                alt={item.title}
                                fill
                                sizes="(max-width: 1279px) 50vw, 33vw"
                                className="object-cover"
                                style={{ backfaceVisibility: 'hidden' }}
                                onError={() => setFailedImages((previous) => new Set(previous).add(photo))}
                              />
                            ) : (
                              <span className="flex h-full items-center justify-center text-base text-[#5F5854]">Image unavailable</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <h3 className="my-2.5 text-balance text-[15px] font-semibold uppercase leading-tight tracking-[0.06em] text-[#2C1810] md:mb-3 md:mt-3.5 md:text-[17px] md:tracking-[0.12em]">
                        {item.title}
                      </h3>

                      <button
                        type="button"
                        onClick={() => router.push(isStyle ? item.bookingLink : item.link)}
                        aria-label={isStyle ? `Book ${item.title}` : `${seeStylesLabel(withPhotos(item).length)} in ${item.title}`}
                        className="mx-auto mt-auto min-h-11 whitespace-nowrap bg-[#2C1810] px-4 text-base font-semibold text-white transition-colors hover:bg-[#4A2C1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810] md:px-[22px]"
                      >
                        {isStyle ? 'Book now' : seeStylesLabel(withPhotos(item).length)}
                      </button>
                    </div>
                  );
                })}
              </div>
              {!loading && !loadError && displayItems.length === 0 && (
                <div className="border border-neutral-200 bg-white p-10 text-center">
                  <h2 className="text-lg font-medium text-[#2C1810]">No styles found</h2>
                  <p className="mt-2 text-sm text-neutral-600">Try a different search or clear your selected filters.</p>
                  <button type="button" onClick={clearFilters} className="mt-5 min-h-11 bg-[#2C1810] px-6 text-xs font-semibold uppercase tracking-wider text-white">Clear filters</button>
                </div>
              )}
            </div>
          </div>
        </div>

        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex items-end bg-black/45 lg:hidden" role="dialog" aria-modal="true" aria-labelledby="mobile-gallery-filters" onMouseDown={(event) => { if (event.target === event.currentTarget) setMobileFiltersOpen(false); }}>
            <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-[24px] bg-white px-5 pt-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 id="mobile-gallery-filters" className="font-serif text-2xl text-[#2C1810]">Filter</h2>
                <button type="button" onClick={() => setMobileFiltersOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100" aria-label="Close filters"><X className="h-5 w-5" /></button>
              </div>
              {renderFilters()}
              <div className="sticky bottom-0 -mx-5 mt-4 bg-white px-5 pb-6 pt-3">
                <button type="button" onClick={() => setMobileFiltersOpen(false)} className="min-h-[52px] w-full bg-[#2C1810] px-5 text-base font-semibold text-white">
                  Show {displayItems.length} {displayItems.length === 1 ? 'style' : 'styles'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal for Image Viewing */}
        {isModalOpen && selectedCategory && (
          <div ref={modalRef} className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#1B0F0A]/95 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="gallery-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
            <div className="relative my-auto grid w-full max-w-7xl overflow-hidden rounded-[5px] border border-[#D4BDAA] bg-[#F8F1E8] shadow-[0_30px_90px_rgba(0,0,0,0.45)] lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
              <button
                onClick={closeModal}
                ref={closeButtonRef}
                className="absolute right-4 top-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-[#B8754E] bg-[#FBF6EF]/95 text-[#2C1810] transition-colors hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#B8754E] focus:ring-offset-2 sm:right-6 sm:top-6"
                aria-label="Close gallery viewer"
              >
                <X size={20} />
              </button>

              <div className="border-b border-[#E3D4C8] p-4 pb-3 sm:p-6 sm:pb-4 lg:border-b-0 lg:border-r lg:p-8">
                <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-[#E8DED4] sm:aspect-[4/3] lg:aspect-[5/4]">
                  {!failedImages.has(selectedCategory.images[currentImageIndex]) ? (
                    <Image
                      src={selectedCategory.images[currentImageIndex]}
                      alt={selectedCategory.imageAltTexts?.[currentImageIndex] || `${selectedCategory.title} hairstyle ${currentImageIndex + 1}`}
                      fill
                      priority
                      sizes="(max-width: 1023px) 100vw, 65vw"
                      className="h-full w-full object-cover"
                      onError={() => setFailedImages((previous) => new Set(previous).add(selectedCategory.images[currentImageIndex]))}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-[#6E5C52]">Image unavailable</div>
                  )}

                  {selectedCategory.images.length > 1 && (
                    <>
                      <button onClick={handlePrevImage} className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#B8754E] bg-[#FBF6EF]/90 text-[#B0633E] shadow-sm transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-white sm:left-5" aria-label="Previous image">
                        <ChevronLeft size={24} />
                      </button>
                      <button onClick={handleNextImage} className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#B8754E] bg-[#FBF6EF]/90 text-[#B0633E] shadow-sm transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-white sm:right-5" aria-label="Next image">
                        <ChevronRight size={24} />
                      </button>
                    </>
                  )}
                </div>

                {selectedCategory.images.length > 1 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1 sm:justify-center">
                    {selectedCategory.images.map((image, index) => (
                      <button
                        key={index}
                        onClick={() => setCurrentImageIndex(index)}
                        className={`relative h-16 w-14 flex-shrink-0 overflow-hidden rounded-[3px] transition sm:h-20 sm:w-18 ${
                          index === currentImageIndex
                            ? 'ring-2 ring-[#B8754E] ring-offset-2 ring-offset-[#F8F1E8]'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                        aria-label={`View image ${index + 1} of ${selectedCategory.images.length}`}
                        aria-current={index === currentImageIndex ? 'true' : undefined}
                      >
                        <Image src={selectedCategory.thumbnailImages?.[index] || image} alt={selectedCategory.imageAltTexts?.[index] || `${selectedCategory.title} thumbnail ${index + 1}`} fill sizes="72px" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex min-h-[360px] flex-col justify-center px-6 py-12 sm:px-10 lg:min-h-0 lg:px-12 lg:py-16">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B0633E]">
                  {(selectedCategory.description?.split(' - ')[0] || 'Gallery')} Styles
                </p>
                <h2 id="gallery-dialog-title" className="mt-6 max-w-md font-serif text-4xl leading-[0.98] tracking-[-0.03em] text-[#2C1810] sm:text-5xl lg:text-6xl">
                  {selectedCategory.title}
                </h2>
                <span aria-hidden="true" className="mt-8 h-0.5 w-14 bg-[#B8754E]" />

                <p className="mt-16 text-sm tracking-[0.08em] text-[#5E4D44]">
                  <span className="font-semibold text-[#B0633E]">{String(currentImageIndex + 1).padStart(2, '0')}</span>
                  {' / '}
                  {String(selectedCategory.images.length).padStart(2, '0')}
                </p>
                <button
                  onClick={() => router.push(selectedCategory.bookingLink ?? selectedCategory.link)}
                  className="mt-6 min-h-14 w-full max-w-xs bg-[#2C1810] px-8 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-[#45271B] focus:outline-none focus:ring-2 focus:ring-[#B8754E] focus:ring-offset-2"
                >
                  Book This Style
                </button>
                <button type="button" onClick={closeModal} className="mt-7 w-fit border-b border-[#B8754E] pb-1 text-sm text-[#4E3A31] transition-colors hover:text-[#B0633E]">
                  Back to Gallery
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <FooterWrapper />
    </>
  );
}
