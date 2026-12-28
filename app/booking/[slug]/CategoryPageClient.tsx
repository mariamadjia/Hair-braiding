"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, Ruler, Rows3 } from "lucide-react";

import "@/components/capitals.css";
import { Button } from "@/components/ui/button";
import type { BookingCategory, BookingSubcategory } from "@/lib/booking-types";
import Navbar from "@/components/Navbar";
import HelpLine from "@/components/HelpLine";
import PhotoPicker, { type PickerItem } from "@/components/PhotoPicker";
import SmartImage from "@/components/SmartImage";
import LengthGuideOverlay from "@/components/LengthGuideOverlay";
import { formatPrice, sortLengthOptionsByPrice } from "@/lib/utils/price";
import SizeGuideOverlay from "@/components/SizeGuideOverlay";
import { focus, priceText, serif, softButton } from "@/lib/booking-styles";
import { guideKeyForSize, useGuideSettings } from "@/lib/guides";
import { itemPriceRangeLabel, subcategoryPriceRangeLabel } from "@/lib/pricing-ranges";
import { serviceName } from "@/lib/service-cards";
import { styleCount, styleDescription, styleTitle } from "@/lib/style-rows";
import { toProxyUrl } from "@/lib/utils/image";


// These styles are about their curly ends, so the crop sits lower on the photo.
const PHOTO_POSITION: Record<string, string> = { "french-curls": "50% 58%", "goddess-braids": "50% 70%" };
// The big photo on computers is wider, so the crop is set again to keep the top of the head in view.
const BIG_PHOTO_POSITION: Record<string, string> = {
    "french-curls": "50% 30%",
    "goddess-braids": "50% 25%",
    "islands-twists": "50% 12%",
    "senegalese-twists": "50% 12%",
    "soft": "50% 12%",
};

type ModalQuote = { servicePriceCents: number; depositCents: number; remainingBalanceCents: number };

function itemPriceLabel(item: NonNullable<BookingCategory["items"]>[number]): string {
    return itemPriceRangeLabel(item) ?? formatPrice(item.price);
}

function StyleRow({ categorySlug, style, preload }: { categorySlug: string; style: BookingSubcategory; preload: boolean }) {
    const name = styleTitle(style.name);
    const photo = style.image || style.images?.[0];
    const description = styleDescription(categorySlug, style);
    const price = subcategoryPriceRangeLabel(style);

    return (
        <article className="relative flex gap-3.5 py-3.5 sm:items-center sm:gap-8 sm:py-5">
            <div className="relative h-28 w-[84px] shrink-0 overflow-hidden bg-[#F1EEEB] sm:h-[132px] sm:w-[120px]">
                {photo && (
                    <SmartImage
                        src={toProxyUrl(photo)}
                        alt={`${name} hairstyle`}
                        width={600}
                        height={800}
                        sizes="(max-width: 639px) 84px, 120px"
                        preload={preload}
                        className="h-full w-full object-cover"
                        style={{ objectPosition: PHOTO_POSITION[style.slug] ?? "50% 28%" }}
                    />
                )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-8">
                <div className="min-w-0 sm:flex-1">
                    <h2 className={`${serif} cap-title cap-row ${name.length > 16 ? "text-2xl" : "text-[27px]"} !leading-[1.05] sm:text-4xl`}>{name}</h2>
                    {description && <p className="cap-text mt-[3px] line-clamp-2 text-[15px] leading-[1.4] text-[#5F5854] sm:mt-2 sm:line-clamp-none sm:text-lg">{description}</p>}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 pt-1 sm:mt-0 sm:gap-8 sm:pt-0">
                    <p className={`${priceText} cap-price whitespace-nowrap text-base sm:text-[19px]`}>{price}</p>
                    {/* The ::after covers the row, so the photo and text are clickable too. */}
                    <Link href={`/booking/${categorySlug}/${style.slug}`} className={`${softButton} cap-button after:absolute after:inset-0`}>
                        Select <span className="sr-only">{name}</span>
                    </Link>
                </div>
            </div>
        </article>
    );
}

function pickerItem(categorySlug: string, style: BookingSubcategory): PickerItem {
    const photo = style.image || style.images?.[0];
    return {
        slug: style.slug,
        name: styleTitle(style.name),
        description: styleDescription(categorySlug, style),
        photo: photo ? toProxyUrl(photo) : null,
        photoPosition: BIG_PHOTO_POSITION[style.slug] ?? "50% 28%",
        price: subcategoryPriceRangeLabel(style),
        href: `/booking/${categorySlug}/${style.slug}`,
        count: styleCount(style.items ?? []),
        button: "Select",
    };
}

export default function CategoryPageClient({ category }: { category: BookingCategory }) {

    const router = useRouter();

    const items = category.items ?? [];
    const subcategories = category.subcategories ?? [];
    const hasSubcategories = subcategories.length > 0;
    const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(null);
    const [selectedLength, setSelectedLength] = useState<string | null>(null);
    const [photoItemIndex, setPhotoItemIndex] = useState<number | null>(null);
    const [photoImageIndex, setPhotoImageIndex] = useState(0);
    const [selectedTexture, setSelectedTexture] = useState<string | null>(null);
    const [selectedFoundation, setSelectedFoundation] = useState<"REGULAR" | "KNOTLESS" | null>(null);
    const [showLengthGuide, setShowLengthGuide] = useState(false);
    const [showSizeGuide, setShowSizeGuide] = useState(false);
    const [modalQuote, setModalQuote] = useState<ModalQuote | null>(null);
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const guides = useGuideSettings();
    const openModalForItem = (index: number) => {
        const item = items[index];
        setSelectedItemIndex(index);
        setSelectedLength(item?.lengthOptions?.length ? null : "__fixed__");
        setSelectedTexture(item?.hairTextures?.[0] ?? null);
        setSelectedFoundation(null);
        setModalQuote(null);
        setQuoteError(null);
        setShowLengthGuide(false);
    };

    const openPhotoModal = (index: number) => {
        if (items[index]?.image || items[index]?.images?.length) {
            setPhotoItemIndex(index);
            setPhotoImageIndex(0);
        }
    };

    const selectedItem = selectedItemIndex !== null ? items[selectedItemIndex] : null;
    const selectedSizeGuide = guides?.sizes.find(size => size.guideKey === (selectedItem?.sizeGuideKey || guideKeyForSize(selectedItem?.name)));
    const lengthOptions = sortLengthOptionsByPrice(selectedItem?.lengthOptions);
    const selectedLengthOption = lengthOptions.find((option) => option.id?.toString() === selectedLength);
    const photoItem = photoItemIndex !== null ? items[photoItemIndex] : null;
    const photoGallery = photoItem?.images?.length ? photoItem.images : photoItem?.image ? [photoItem.image] : [];
    const hasMultiplePhotos = photoGallery.length > 1;

    const closeModal = () => {
        setSelectedItemIndex(null);
        setSelectedLength(null);
        setSelectedTexture(null);
        setSelectedFoundation(null);
        setShowLengthGuide(false);
        setShowSizeGuide(false);
        setModalQuote(null);
        setQuoteError(null);
    };

    useEffect(() => {
        if (!selectedItem?.id || selectedItem.pricingMode !== "FIXED" || (selectedItem.foundationChoicesEnabled && !selectedFoundation)) return;
        const controller = new AbortController();
        setQuoteLoading(true); setQuoteError(null); setModalQuote(null);
        fetch("/api/booking/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ serviceId: selectedItem.id, lengthOptionId: null, foundation: selectedFoundation, addOnIds: [] }), signal: controller.signal })
            .then(async response => { const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || payload.message || "Unable to confirm price."); return payload; })
            .then(setModalQuote)
            .catch(error => { if (!(error instanceof DOMException && error.name === "AbortError")) setQuoteError(error instanceof Error ? error.message : "Unable to confirm price."); })
            .finally(() => setQuoteLoading(false));
        return () => controller.abort();
    }, [selectedItem?.id, selectedItem?.pricingMode, selectedItem?.foundationChoicesEnabled, selectedFoundation]);

    const closePhotoModal = () => {
        setPhotoItemIndex(null);
        setPhotoImageIndex(0);
    };

    const showNextPhoto = () => {
        if (!hasMultiplePhotos) return;
        setPhotoImageIndex((prev) => (prev + 1) % photoGallery.length);
    };

    const showPrevPhoto = () => {
        if (!hasMultiplePhotos) return;
        setPhotoImageIndex((prev) => (prev - 1 + photoGallery.length) % photoGallery.length);
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (showSizeGuide) {
                    setShowSizeGuide(false);
                } else if (showLengthGuide) {
                    setShowLengthGuide(false);
                } else if (photoItemIndex !== null) {
                    closePhotoModal();
                } else if (selectedItemIndex !== null) {
                    closeModal();
                }
            }
            if (photoItemIndex !== null && hasMultiplePhotos) {
                if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    showPrevPhoto();
                } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    showNextPhoto();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [photoItemIndex, selectedItemIndex, hasMultiplePhotos, showLengthGuide, showSizeGuide]);

    const handleModalSelect = () => {
        if (!selectedItem || !selectedLength) return;
        if (selectedItem.foundationChoicesEnabled && !selectedFoundation) return;
        if (selectedItem.hairTextures?.length && !selectedTexture) return;

        const option = lengthOptions.find((opt) => opt.id?.toString() === selectedLength);

        const params = new URLSearchParams({
            categorySlug: category.slug,
            serviceId: selectedItem.id?.toString() ?? "",
            service: selectedItem.name,
            length: option?.name ?? "",
            lengthOptionId: option?.id?.toString() ?? "",
            price: option?.price ?? selectedItem.price ?? "",
            description: selectedItem.description ?? "Professional braiding service",
            texture: selectedTexture ?? "",
            foundation: selectedFoundation ?? "",
            image: selectedItem.image ?? subcategories[0]?.image ?? "",
        });
        router.push(`/checkout?${params.toString()}`);
        closeModal();
    };

    return (
        <>
            <Navbar />
            <main className="capitals min-h-[calc(100dvh-62px)] bg-white font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums">
                <header className="px-4 pb-3.5 pt-1.5 text-center sm:px-8 sm:pb-8 sm:pt-6">
                    <Link href="/services" className={`${focus} cap-link inline-flex min-h-11 items-center gap-1 font-semibold text-[#2A2523] hover:text-[#5F5854]`}>
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        All services
                    </Link>
                    <h1 className={`${serif} cap-title text-[38px] leading-[1.05] sm:mt-1.5 sm:text-[52px] lg:text-[64px]`}>{serviceName(category.name)}</h1>
                    <p className="cap-text mt-1 text-base text-[#5F5854] sm:mt-3 sm:text-[19px]">
                        <span className={hasSubcategories ? "pointer-wide:hidden" : undefined}>Choose your style.</span>
                        {hasSubcategories && <span className="hidden pointer-wide:inline">Choose a style to see it.</span>}
                    </p>
                </header>

                <section aria-label="Styles" className="mx-auto w-full max-w-[904px] px-4 sm:px-8 pointer-wide:max-w-[1144px]">
                    {hasSubcategories ? (
                        <>
                        <div data-testid="style-rows" className="divide-y divide-[#E6E2DF] pointer-wide:hidden">
                            {subcategories.map((subcategory, index) => (
                                <StyleRow key={subcategory.slug} categorySlug={category.slug} style={subcategory} preload={index < 3} />
                            ))}
                        </div>
                        <PhotoPicker label="Styles" testId="style-picker" items={subcategories.map(style => pickerItem(category.slug, style))} />
                        </>
                    ) : (
                        <div className="space-y-6">
                        {items.map((item, index) => (
                            <div
                                key={`${item.name}-${index}`}
                                className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-[#E6E2DF] bg-white py-6 px-6 md:px-8 transition-all duration-300 hover:border-[#BDB5AF]"
                            >
                                <div className="w-full text-neutral-900">
                                    <span className="cap-title block text-base md:text-lg font-light tracking-wide">
                                        {item.name}
                                    </span>
                                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-neutral-600 font-light">
                                        {item.lengthOptions && item.lengthOptions.length > 0 && (
                                            <span className="font-medium">
                                                {itemPriceLabel(item)}
                                            </span>
                                        )}
                                        {item.lengthOptions && item.lengthOptions.length > 0 && (
                                            <span className="text-neutral-500">• {item.lengthOptions.length} length {item.lengthOptions.length === 1 ? 'option' : 'options'}</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center justify-end gap-2 md:gap-3 shrink-0">
                                    {item.image && (
                                        <button
                                            type="button"
                                            onClick={() => openPhotoModal(index)}
                                            className="rounded-none border border-neutral-300 bg-transparent px-4 md:px-5 py-2 text-[10px] font-medium uppercase tracking-[0.25em] text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-900 whitespace-nowrap"
                                        >
                                            View Photo
                                        </button>
                                    )}
                                    <Button
                                        className="rounded-none bg-[#2C1810] text-white px-4 py-2 text-[10px] md:text-xs uppercase tracking-wider font-semibold hover:bg-[#1a0f0a] transition-colors shrink-0 whitespace-nowrap"
                                        onClick={() => openModalForItem(index)}
                                    >
                                        Book Now
                                    </Button>
                                </div>
                            </div>
                        ))}
                        </div>
                    )}
                </section>
                <HelpLine />
            </main>

            {photoItem && photoGallery.length > 0 && (
                <div 
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-4 md:py-8"
                    onClick={closePhotoModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="photo-modal-title"
                >
                    <div
                        className="relative w-full max-w-lg overflow-hidden rounded-sm bg-white shadow-[0_20px_60px_rgb(0,0,0,0.3)]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={closePhotoModal}
                            className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-md hover:bg-white transition"
                            aria-label="Close photo"
                        >
                            ×
                        </button>
                        <div className="relative aspect-[3/4] w-full overflow-hidden">
                            <Image 
                                src={photoGallery[photoImageIndex]} 
                                alt={`${photoItem.name} photo ${photoImageIndex + 1}`} 
                                fill
                                className="object-cover"
                                sizes="(max-width: 768px) 100vw, 512px"
                            />
                            {hasMultiplePhotos && (
                                <>
                                    <button
                                        type="button"
                                        onClick={showPrevPhoto}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/30 px-3 py-1.5 text-sm font-semibold text-white shadow-md hover:bg-black/50 backdrop-blur-sm"
                                        aria-label="Previous photo"
                                    >
                                        ‹
                                    </button>
                                    <button
                                        type="button"
                                        onClick={showNextPhoto}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/30 px-3 py-1.5 text-sm font-semibold text-white shadow-md hover:bg-black/50 backdrop-blur-sm"
                                        aria-label="Next photo"
                                    >
                                        ›
                                    </button>
                                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1">
                                        {photoGallery.map((_, idx) => (
                                            <span
                                                key={idx}
                                                className={`h-1.5 w-6 rounded-full transition ${
                                                    idx === photoImageIndex ? "bg-neutral-900" : "bg-neutral-300"
                                                }`}
                                            />
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="p-6 bg-white">
                            <h3 id="photo-modal-title" className="text-base font-light tracking-wide text-neutral-900">{photoItem.name}</h3>
                            {photoItem.description && (
                                <p className="mt-2 text-sm text-neutral-600 font-light">{photoItem.description}</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {selectedItem && (selectedItem.pricingMode === "FIXED" || lengthOptions.length > 0) && (
                <div 
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" 
                    onClick={closeModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="options-modal-title"
                >
                    <div
                        className={`relative flex h-[min(600px,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] w-full max-w-[380px] flex-col rounded-xl bg-white text-neutral-900 shadow-[0_20px_60px_rgb(0,0,0,0.3)] transition-transform duration-300 lg:h-[min(720px,calc(100dvh-2rem))] ${showLengthGuide || showSizeGuide ? "overflow-hidden lg:-translate-x-[17rem] lg:overflow-visible" : "overflow-hidden"}`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="relative shrink-0 border-b border-neutral-200/60 bg-white px-6 py-5 pr-16 text-left md:px-8 md:py-6">
                            <button type="button" onClick={closeModal} className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus:ring-2 focus:ring-neutral-900" aria-label="Close modal">×</button>
                            <h2 id="options-modal-title" className="text-xl font-light tracking-wide text-neutral-900 md:text-2xl">{selectedItem.name}</h2>
                            {selectedItem.description && (
                                <p className="text-sm text-neutral-600 font-light">{selectedItem.description}</p>
                            )}
                            <p className="mt-3 text-sm font-medium text-neutral-900">{selectedItem.pricingMode === "FIXED" ? "Confirm your service." : "Choose your preferred length."}</p>
                            <div className="mt-2 flex flex-wrap gap-x-5">
                            {guides?.sizeGuideEnabled && selectedSizeGuide?.imageUrl && <button type="button" onClick={() => setShowSizeGuide(true)} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#2C1810] underline underline-offset-4"><Rows3 className="h-4 w-4" /> View size guide</button>}
                            {guides?.lengthGuideEnabled && <button type="button" onClick={() => setShowLengthGuide(true)} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#2C1810] underline decoration-[#2C1810]/40 underline-offset-4 transition hover:decoration-[#2C1810] focus:outline-none focus:ring-2 focus:ring-[#2C1810] focus:ring-offset-2">
                                <Ruler className="h-4 w-4" /> View length guide
                            </button>}
                            </div>
                        </div>

                        <div className="relative flex-1 space-y-2 overflow-y-auto px-6 py-4 md:px-8">
                            {selectedItem.foundationChoicesEnabled && <div className="mb-5 space-y-3 border-b border-neutral-200 pb-5"><p className="text-sm font-medium text-neutral-900">Choose your braid foundation.</p><div className="grid grid-cols-2 gap-3">{([['REGULAR', 'Regular'], ['KNOTLESS', 'Knotless']] as const).map(([value, label]) => { const selected = selectedFoundation === value; return <button key={value} type="button" onClick={() => setSelectedFoundation(value)} className={`min-h-16 rounded-lg border p-4 text-left transition ${selected ? 'border-[#2C1810] bg-[#FAF7F2]' : 'border-neutral-200 hover:border-neutral-400'}`}><span className="flex items-center gap-2 text-sm font-semibold"><span className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${selected ? 'border-[#2C1810] bg-[#2C1810] text-white' : 'border-neutral-300'}`}>{selected ? '✓' : ''}</span>{label}</span></button>; })}</div></div>}
                            {selectedItem.pricingMode === "FIXED" && <div className="rounded-xl border-2 border-[#2C1810] bg-[#FAF7F2] px-5 py-5"><div className="flex items-center justify-between gap-4"><div className="flex items-start gap-4"><span className="mt-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#2C1810]"><span className="h-2.5 w-2.5 rounded-full bg-[#2C1810]" /></span><div><p className="font-medium text-neutral-900">{selectedItem.name}</p><p className="mt-1 text-sm text-neutral-500">{quoteLoading ? "Confirming deposit…" : modalQuote ? `${formatPrice(modalQuote.depositCents / 100)} deposit required` : "Deposit required"}</p></div></div><p className="text-xl font-medium text-neutral-900">{modalQuote ? formatPrice(modalQuote.servicePriceCents / 100) : formatPrice(selectedItem.price)}</p></div>{quoteError && <p role="alert" className="mt-4 text-sm text-red-600">{quoteError}</p>}</div>}
                            {lengthOptions.map((option, idx) => {
                                const optionKey = option.id?.toString() || `option-${idx}`;
                                const isSelected = selectedLength === optionKey;
                                return (
                                    <div key={optionKey} className="space-y-3">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedLength(optionKey);
                                                if (selectedItem?.hairTextures?.length) {
                                                    setSelectedTexture((prev) => prev ?? selectedItem.hairTextures?.[0] ?? null);
                                                }
                                            }}
                                            className={`flex min-h-20 w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition focus:outline-none focus:ring-2 focus:ring-[#2C1810] focus:ring-offset-1 ${
                                                isSelected
                                                    ? "border-[#2C1810] bg-[#FAF7F2] shadow-sm"
                                                    : "border-neutral-200 bg-white hover:border-neutral-400"
                                            }`}
                                        >
                                            <div className="flex items-start gap-4">
                                                <span
                                                    className={`mt-[3px] inline-flex h-4 w-4 items-center justify-center rounded-full border-2 transition ${
                                                        isSelected ? "border-neutral-900" : "border-neutral-300"
                                                    }`}
                                                >
                                                    {isSelected && <span className="h-2 w-2 rounded-full bg-neutral-900" />}
                                                </span>
                                                <div className="space-y-1">
                                                    {option.name && (
                                                        <div className="text-sm font-medium tracking-wide text-neutral-900">
                                                            {option.name === "Arm Pit" ? "Armpit" : option.name}
                                                        </div>
                                                    )}
                                                    {option.notes && (
                                                        <div className="text-xs text-neutral-500 font-light">{option.notes}</div>
                                                    )}
                                                </div>
                                            </div>
                                            {option.price && (
                                                <span className="text-base font-medium text-neutral-900">{formatPrice(option.price)}</span>
                                            )}
                                        </button>
                                        {isSelected && selectedItem?.hairTextures?.length ? (
                                            <div className="pl-9 pr-4">
                                                <div className="rounded-none border border-neutral-200 bg-neutral-50 p-4">
                                                    <label className="block text-[10px] font-medium uppercase tracking-[0.3em] text-neutral-600 mb-2">
                                                        Select Human Hair Texture
                                                    </label>
                                                    <select
                                                        value={selectedTexture ?? ""}
                                                        onChange={(event) => setSelectedTexture(event.target.value || null)}
                                                        className="w-full rounded-none border border-neutral-300 bg-white px-4 py-2.5 text-sm font-light text-neutral-900 transition focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900 hover:border-neutral-400"
                                                    >
                                                        {selectedItem.hairTextures.map((texture) => (
                                                            <option key={texture} value={texture}>
                                                                {texture}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                            {lengthOptions.length === 0 && selectedItem?.hairTextures?.length ? (
                                <div className="rounded-none border border-neutral-200 bg-neutral-50 p-4">
                                    <label className="mb-2 block text-[10px] font-medium uppercase tracking-[0.3em] text-neutral-600" htmlFor="category-texture-only-selection">Select Human Hair Texture</label>
                                    <select id="category-texture-only-selection" value={selectedTexture ?? ""} onChange={(event) => setSelectedTexture(event.target.value || null)} className="w-full rounded-none border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900">
                                        {selectedItem.hairTextures.map(texture => <option key={texture} value={texture}>{texture}</option>)}
                                    </select>
                                </div>
                            ) : null}
                        </div>

                        <div className="relative shrink-0 border-t border-neutral-200 bg-white p-4 shadow-[0_-12px_24px_rgba(0,0,0,0.08)] md:px-8">
                            {selectedItem.pricingMode === "FIXED" && modalQuote && <p className="mb-3 text-center text-xs text-neutral-600">{formatPrice(modalQuote.depositCents / 100)} due today · {formatPrice(modalQuote.remainingBalanceCents / 100)} remaining</p>}
                            <Button type="button" disabled={!selectedLength || (selectedItem.foundationChoicesEnabled ? !selectedFoundation : false) || (selectedItem.hairTextures?.length ? !selectedTexture : false) || (selectedItem.pricingMode === "FIXED" && (!modalQuote || quoteLoading))} onClick={handleModalSelect} className="w-full rounded-lg bg-[#2C1810] py-3 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#1a0f0a] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500 disabled:hover:bg-neutral-300">
                                Book Now{selectedItem.pricingMode === "FIXED" && modalQuote ? ` · ${formatPrice(modalQuote.servicePriceCents / 100)}` : selectedLengthOption?.price ? ` · ${formatPrice(selectedLengthOption.price)}` : ""}
                            </Button>
                        </div>
                        {showLengthGuide && <LengthGuideOverlay selectedLength={selectedLengthOption?.name} onClose={() => setShowLengthGuide(false)} onShowSize={guides?.sizeGuideEnabled && selectedSizeGuide?.imageUrl ? () => { setShowLengthGuide(false); setShowSizeGuide(true); } : undefined} />}
                        {showSizeGuide && selectedSizeGuide && <SizeGuideOverlay profile={selectedSizeGuide} onClose={() => setShowSizeGuide(false)} onShowLength={guides?.lengthGuideEnabled ? () => { setShowSizeGuide(false); setShowLengthGuide(true); } : undefined} />}
                    </div>
                </div>
            )}
        </>
    );
}
