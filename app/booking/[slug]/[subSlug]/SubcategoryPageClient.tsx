"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";

import type { BookingCategory, BookingSubcategory, BookingItem, BookingAddOn } from "@/lib/booking-types";
import Navbar from "@/components/Navbar";
import SmartImage from "@/components/SmartImage";
import HairFigure from "@/components/HairFigure";
import SizeGuideOverlay from "@/components/SizeGuideOverlay";
import { guideKeyForSize, useGuideSettings } from "@/lib/guides";
import { FIGURE_HEIGHT, FIGURE_WIDTH, findGuideLength } from "@/lib/length-guide";
import { itemPriceRangeLabel } from "@/lib/pricing-ranges";
import { serviceName } from "@/lib/service-cards";
import { choiceCount, choiceIntro, lengthLabel, sizeTitle, styleDescription, styleTitle } from "@/lib/style-rows";
import { formatPrice, sortLengthOptionsByPrice } from "@/lib/utils/price";
import { toProxyUrl } from "@/lib/utils/image";
import { API_BASE_URL } from "@/lib/config/api";

const serif = "font-[family-name:var(--font-cormorant)] font-medium";
const focus = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#B07A24]";
const darkButton = `${focus} inline-flex items-center justify-center bg-[#2C1810] font-semibold text-white transition-colors hover:bg-[#4A2C1D]`;
const textLink = `${focus} inline-flex min-h-9 items-center font-semibold text-[#8F5E15] underline underline-offset-4 hover:text-[#744B0E]`;
const choiceRow = "flex cursor-pointer items-center border-b border-[#EBDCC8] text-[17px] transition-colors has-[:checked]:bg-[#FBF6EE] has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-3 has-[:focus-visible]:outline-[#B07A24]";

/**
 * Size photos are stored with their full address. toProxyUrl answers differently on the server and in
 * the browser for those, which breaks hydration and sends the original file instead of a resized one.
 */
function sizePhotoUrl(url: string): string {
    const proxied = toProxyUrl(url);
    return proxied.startsWith("/api/proxy-image") && url.startsWith("https://") ? url : proxied;
}

type ModalQuote = { servicePriceCents: number; depositCents: number; remainingBalanceCents: number };

function sortItemsBySize(items: BookingItem[]): BookingItem[] {
    return [...items].sort((a, b) => (a.displayOrder ?? Number.MAX_SAFE_INTEGER)
        - (b.displayOrder ?? Number.MAX_SAFE_INTEGER));
}

function optionPrice(item: BookingItem, option: NonNullable<BookingItem["lengthOptions"]>[number], foundation: "REGULAR" | "KNOTLESS" | null) {
    const regular = Number((option.price || "0").replace(/[^0-9.]/g, "")) || 0;
    if (foundation !== "KNOTLESS") return regular;
    if (item.knotlessPricingMode === "SEPARATE") {
        return Number((option.knotlessPrice || "0").replace(/[^0-9.]/g, "")) || 0;
    }
    return regular + (Number((item.knotlessPriceAdjustment || "0").replace(/[^0-9.]/g, "")) || 0);
}

/** Follows a visually hidden radio input marked "peer". */
function RadioDot() {
    return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[#64483C] bg-white peer-checked:border-[#2C1810] peer-checked:bg-[#2C1810] peer-checked:shadow-[inset_0_0_0_3px_#fff]" aria-hidden="true" />;
}

function SizeRow({ item, showPhoto, preload, onPhotos, onBook }: { item: BookingItem; showPhoto: boolean; preload: boolean; onPhotos: () => void; onBook: () => void }) {
    const name = styleTitle(item.name).replace(/(\w)\(/g, "$1 (");
    const photos = item.sizePhotos?.length ?? 0;
    const photoCount = `${photos} photo${photos === 1 ? "" : "s"}`;
    const count = choiceCount(item);
    const price = <p className="whitespace-nowrap text-lg font-semibold text-[#8F5E15] lg:text-2xl">{itemPriceRangeLabel(item) ?? formatPrice(item.price)}</p>;
    const heading = <h2 className={`${serif} ${name.length > 14 ? "text-[23px]" : "text-[27px]"} !leading-[1.05] sm:text-[30px] lg:text-4xl`}>{name}</h2>;
    const bookButton = (
        <button type="button" onClick={onBook} className={`${darkButton} min-h-11 whitespace-nowrap px-3.5 text-base sm:min-h-12 sm:px-6`}>
            Book now <span className="sr-only">{name}</span>
        </button>
    );

    if (!showPhoto) {
        return (
            <article className="flex items-center justify-between gap-3 border border-[#D9BE93] bg-white py-3 pl-4 pr-3 sm:min-h-[104px] sm:gap-8 sm:px-8 sm:py-4">
                <div className="min-w-0">
                    {heading}
                    {(count || photos > 0) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 sm:mt-1 sm:gap-x-[22px]">
                            {count && <p className="text-[15px] text-[#503A30] sm:text-[17px]">{count}</p>}
                            {photos > 0 && <button type="button" onClick={onPhotos} className={`${textLink} text-[15px] sm:text-base`}>View {photoCount} <span className="sr-only">of {name}</span></button>}
                        </div>
                    )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-8">{price}{bookButton}</div>
            </article>
        );
    }

    return (
        <article className="grid grid-cols-[104px_minmax(0,1fr)] border border-[#D9BE93] bg-white sm:grid-cols-[180px_minmax(0,1fr)_200px] lg:grid-cols-[220px_minmax(0,1fr)_230px]">
            <button type="button" onClick={onPhotos} aria-label={`View ${photoCount} of ${name}`} className={`${focus} relative min-h-[120px] cursor-pointer bg-[#F3EADC] sm:min-h-[190px]`}>
                <SmartImage
                    src={sizePhotoUrl(item.sizePhotos?.[0] ?? "")}
                    alt=""
                    width={600}
                    height={800}
                    sizes="(max-width: 639px) 104px, (max-width: 1023px) 180px, 220px"
                    preload={preload}
                    className="absolute inset-0 h-full w-full object-cover object-[50%_20%]"
                />
                <span className="absolute bottom-0 left-0 bg-[#2C1810] px-[9px] py-[7px] text-sm leading-none text-white">{photoCount}</span>
            </button>
            <div className="flex min-w-0 flex-col py-2.5 pl-3.5 pr-3 sm:contents">
                <div className="min-w-0 sm:flex sm:flex-col sm:justify-center sm:gap-[7px] sm:px-6 lg:px-8">
                    {heading}
                    {count && <p className="text-[15px] leading-[1.35] text-[#503A30] sm:text-[17px]">{count}</p>}
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 pt-1 sm:my-[22px] sm:flex-col sm:items-stretch sm:justify-center sm:gap-3 sm:border-l sm:border-[#D9BE93] sm:px-6 sm:pt-0 lg:px-8">{price}{bookButton}</div>
            </div>
        </article>
    );
}

export default function SubcategoryPageClient({ category, subcategory }: { category: BookingCategory; subcategory: BookingSubcategory }) {
    const router = useRouter();

    const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(null);
    const [selectedLength, setSelectedLength] = useState<string | null>(null);
    const [photoItemIndex, setPhotoItemIndex] = useState<number | null>(null);
    const [photoImageIndex, setPhotoImageIndex] = useState(0);
    const [selectedTexture, setSelectedTexture] = useState<string | null>(null);
    const [selectedFoundation, setSelectedFoundation] = useState<"REGULAR" | "KNOTLESS" | null>(null);
    const [showSizeGuide, setShowSizeGuide] = useState(false);
    const guides = useGuideSettings();
    const [availableAddOns, setAvailableAddOns] = useState<BookingAddOn[]>([]);
    const [selectedAddOnIds, setSelectedAddOnIds] = useState<number[]>([]);
    const [loadingAddOns, setLoadingAddOns] = useState(false);
    const [modalQuote, setModalQuote] = useState<ModalQuote | null>(null);
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const items = sortItemsBySize(subcategory.items ?? []);
    const subcategoryGalleryImageUrls =
        subcategory.galleryImages && subcategory.galleryImages.length > 0
            ? subcategory.galleryImages
                  .map((image) => image.imageUrl)
                  .filter((url): url is string => Boolean(url))
            : [];

    const subcategoryImages = (
        subcategory.images && subcategory.images.length > 0
            ? subcategory.images
            : subcategoryGalleryImageUrls.length > 0
                ? subcategoryGalleryImageUrls
                : subcategory.image
                    ? [subcategory.image]
                    : []
    ).filter(Boolean).map(toProxyUrl);
    const heroImage = subcategoryImages[0] ?? null;

    const selectedItem = selectedItemIndex !== null ? items[selectedItemIndex] : null;
    const selectedSizeGuide = guides?.sizes.find(size => size.guideKey === (selectedItem?.sizeGuideKey || guideKeyForSize(selectedItem?.name)));
    const lengthOptions = sortLengthOptionsByPrice(selectedItem?.lengthOptions);
    const selectedLengthOption = lengthOptions.find((option) => option.id?.toString() === selectedLength);
    const selectedAddOns = availableAddOns.filter(addOn => selectedAddOnIds.includes(addOn.id));
    const addOnTotal = selectedAddOns.reduce((sum, addOn) => sum + addOn.priceCents, 0) / 100;
    // A "starting at" add-on makes the total a minimum, so the button says "from".
    const totalPrefix = selectedAddOns.some(addOn => addOn.pricingMode === "STARTING_AT") ? "from " : "";

    // The drawing only makes sense for body lengths, not options like "Man Bun".
    const guideLengths = lengthOptions.map(option => findGuideLength(option.name)).filter(length => length !== undefined);
    const selectedGuideLength = findGuideLength(selectedLengthOption?.name);
    const drawnLength = guides?.lengthGuideEnabled === false ? undefined : selectedGuideLength ?? guideLengths[0];
    const depositNote = (selectedLengthOption?.notes || lengthOptions.find(option => option.notes)?.notes || "Deposit required").replace(/\.00\b/, "");

    const title = styleTitle(subcategory.name);
    const description = styleDescription(category.slug, subcategory);
    const intro = choiceIntro(items);
    // Mixing rows with and without a photo looks unfinished, so show photos only when every size has one.
    const showPhotos = items.length > 0 && items.every(item => item.sizePhotos?.length);
    const photoItem = photoItemIndex !== null ? items[photoItemIndex] : null;
    
    const photoGallery = (photoItem?.sizePhotos?.length ? photoItem.sizePhotos : 
        photoItem?.images?.length ? photoItem.images : 
        photoItem?.image ? [photoItem.image] : [])
        .filter(Boolean)
        .map(sizePhotoUrl);
    
    const hasMultiplePhotos = photoGallery.length > 1;

    const openModalForItem = (index: number) => {
        const item = items[index];
        
        setSelectedItemIndex(index);
        setSelectedLength(item?.lengthOptions?.length ? null : "__fixed__");
        setSelectedTexture(item?.hairTextures?.[0] ?? null);
        setSelectedFoundation(null);
        setModalQuote(null);
        setQuoteError(null);
        setShowSizeGuide(false);
    };

    const closeModal = () => {
        setSelectedItemIndex(null);
        setSelectedLength(null);
        setSelectedTexture(null);
        setSelectedFoundation(null);
        setShowSizeGuide(false);
        setAvailableAddOns([]);
        setSelectedAddOnIds([]);
        setModalQuote(null);
        setQuoteError(null);
    };

    useEffect(() => {
        if (!selectedItem?.id || !selectedLengthOption?.id) { setAvailableAddOns([]); setSelectedAddOnIds([]); return; }
        let active = true;
        setLoadingAddOns(true);
        fetch(`${API_BASE_URL}/api/services/${selectedItem.id}/add-ons?lengthOptionId=${selectedLengthOption.id}`)
            .then(async response => { if (!response.ok) throw new Error("Unable to load add-ons"); return response.json(); })
            .then((result: BookingAddOn[]) => { if (active) { setAvailableAddOns(result); setSelectedAddOnIds(current => current.filter(id => result.some(item => item.id === id))); } })
            .catch(() => { if (active) { setAvailableAddOns([]); setSelectedAddOnIds([]); } })
            .finally(() => { if (active) setLoadingAddOns(false); });
        return () => { active = false; };
    }, [selectedItem?.id, selectedLengthOption?.id]);

    useEffect(() => {
        if (!selectedItem?.id || selectedItem.pricingMode !== "FIXED" || (selectedItem.foundationChoicesEnabled && !selectedFoundation)) return;
        const controller = new AbortController();
        setQuoteLoading(true);
        setQuoteError(null);
        setModalQuote(null);
        fetch("/api/booking/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ serviceId: selectedItem.id, lengthOptionId: null, foundation: selectedFoundation, addOnIds: [] }),
            signal: controller.signal,
        }).then(async response => {
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || payload.message || "Unable to confirm price.");
            return payload;
        }).then(setModalQuote).catch(error => {
            if (!(error instanceof DOMException && error.name === "AbortError")) setQuoteError(error instanceof Error ? error.message : "Unable to confirm price.");
        }).finally(() => setQuoteLoading(false));
        return () => controller.abort();
    }, [selectedItem?.id, selectedItem?.pricingMode, selectedItem?.foundationChoicesEnabled, selectedFoundation]);

    const openPhotoModal = (index: number) => {
        const item = items[index];
        
        if (item?.image || item?.images?.length || item?.sizePhotos?.length) {
            setPhotoItemIndex(index);
            setPhotoImageIndex(0);
        }
    };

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
    }, [photoItemIndex, selectedItemIndex, hasMultiplePhotos, showSizeGuide]);

    const handleModalSelect = () => {
        if (!selectedItem || !selectedLength) return;
        if (selectedItem.foundationChoicesEnabled && !selectedFoundation) return;
        if (selectedItem.hairTextures?.length && !selectedTexture) return;

        const option = lengthOptions.find((opt) => opt.id?.toString() === selectedLength);

        const params = new URLSearchParams({
            categorySlug: category.slug,
            subcategorySlug: subcategory.slug,
            serviceId: selectedItem.id?.toString() ?? "",
            style: subcategory.name,
            // A fixed-price item is the service itself, not a size option.
            size: selectedItem.pricingMode === "FIXED" ? "" : selectedItem.name,
            length: option?.name ?? "",
            lengthOptionId: option?.id?.toString() ?? "",
            price: option?.price ?? selectedItem.price ?? "",
            description: selectedItem.description ?? "Professional braiding service",
            texture: selectedTexture ?? "",
            foundation: selectedFoundation ?? "",
            image: selectedItem.image || subcategory.image || "",
        });
        if (selectedAddOnIds.length) params.set("addOns", selectedAddOnIds.join(","));

        router.push(`/checkout?${params.toString()}`);
        closeModal();
    };

    return (
        <div className="font-[family-name:var(--font-figtree)] text-[#2A150D] lining-nums">
            <Navbar />
            <main className="min-h-[calc(100dvh-62px)] bg-white">
                <header className="mx-auto w-full max-w-[1104px] px-4 pb-[18px] pt-1.5 text-center sm:px-8 sm:pb-9 sm:pt-6">
                    <Link href={`/booking/${category.slug}`} className={`${focus} inline-flex min-h-11 items-center gap-1 font-semibold text-[#8F5E15] hover:text-[#744B0E]`}>
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        All {serviceName(category.name).toLowerCase()}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-4 text-left sm:mt-2 sm:justify-center sm:gap-10">
                        {heroImage && (
                            <SmartImage
                                src={heroImage}
                                alt={`${title} hairstyle`}
                                width={600}
                                height={800}
                                sizes="(max-width: 639px) 112px, 220px"
                                preload
                                className="h-[140px] w-28 shrink-0 bg-[#F3EADC] object-cover object-[50%_25%] sm:h-[270px] sm:w-[220px]"
                            />
                        )}
                        <div className="min-w-0">
                            <h1 className={`${serif} ${title.length > 16 ? "text-[30px]" : "text-[38px]"} leading-[1.05] sm:text-[52px] lg:text-[64px]`}>{title}</h1>
                            {description && <p className="mt-1.5 text-base leading-[1.4] text-[#503A30] sm:mt-3 sm:text-[19px]">{description}</p>}
                            {intro && <p className="mt-1.5 text-base leading-[1.4] text-[#8F5E15] sm:text-[19px]">{intro}</p>}
                        </div>
                    </div>
                </header>

                <section aria-label="Sizes" className="mx-auto flex w-full max-w-[1104px] flex-col gap-2.5 px-4 pb-7 sm:gap-4 sm:px-8 sm:pb-[72px]">
                    {items.map((item, index) => (
                        <SizeRow
                            key={item.id ?? `${item.name}-${index}`}
                            item={item}
                            showPhoto={showPhotos}
                            preload={index < 3}
                            onPhotos={() => openPhotoModal(index)}
                            onBook={() => openModalForItem(index)}
                        />
                    ))}
                </section>
            </main>

            {photoItem && photoGallery.length > 0 && (
                <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C0E08]/60 px-4"
                    onClick={closePhotoModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="photo-modal-title"
                >
                    <div className="relative w-full max-w-lg bg-white" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between gap-4 py-2 pl-5 pr-2">
                            <h2 id="photo-modal-title" className={`${serif} text-[28px] !leading-[1.05]`}>{sizeTitle(photoItem, subcategory.name)}</h2>
                            <button type="button" onClick={closePhotoModal} className={`${focus} flex h-11 w-11 shrink-0 items-center justify-center`} aria-label="Close photos">
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="relative aspect-[3/4] max-h-[calc(100dvh-9rem)] w-full overflow-hidden bg-[#F3EADC]">
                            <SmartImage
                                src={photoGallery[photoImageIndex]}
                                alt={`${sizeTitle(photoItem, subcategory.name)}, photo ${photoImageIndex + 1}`}
                                width={900}
                                height={1200}
                                sizes="(max-width: 768px) 100vw, 512px"
                                className="h-full w-full object-cover"
                            />
                            {hasMultiplePhotos && (
                                <>
                                    <button type="button" onClick={showPrevPhoto} className={`${darkButton} absolute left-3 top-1/2 h-11 w-11 -translate-y-1/2`} aria-label="Previous photo">
                                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                                    </button>
                                    <button type="button" onClick={showNextPhoto} className={`${darkButton} absolute right-3 top-1/2 h-11 w-11 -translate-y-1/2`} aria-label="Next photo">
                                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                                    </button>
                                    <p className="absolute bottom-0 left-0 bg-[#2C1810] px-3 py-2 text-sm leading-none text-white">{photoImageIndex + 1} of {photoGallery.length}</p>
                                </>
                            )}
                        </div>
                        {photoItem.description?.includes("\n") && (
                            <p className="whitespace-pre-line px-5 py-4 text-base text-[#503A30]">{photoItem.description}</p>
                        )}
                    </div>
                </div>
            )}

            {selectedItem && (selectedItem.pricingMode === "FIXED" || lengthOptions.length > 0) && (
                <div
                    className="fixed inset-0 z-[60] flex items-end justify-center bg-[#1C0E08]/60 sm:items-center sm:p-6"
                    onClick={closeModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="options-modal-title"
                >
                    <div className={`relative flex max-h-[calc(100dvh-1rem)] w-full flex-col bg-white sm:max-h-full ${drawnLength ? "sm:max-w-[680px]" : "sm:max-w-[480px]"}`} onClick={(e) => e.stopPropagation()}>
                        <div className="relative shrink-0 border-b border-[#D9BE93] px-4 pb-1 pt-3 sm:px-7 sm:pb-3 sm:pt-[22px]">
                            <h2 id="options-modal-title" className={`${serif} pr-11 text-[28px] !leading-[1.05] sm:text-4xl`}>{sizeTitle(selectedItem, subcategory.name)}</h2>
                            {selectedItem.description && <p className="mt-1 whitespace-pre-line text-base text-[#503A30]">{selectedItem.description}</p>}
                            <div className="flex min-h-11 flex-wrap items-center gap-x-[18px]">
                                <p className="text-base text-[#503A30]">{selectedItem.pricingMode === "FIXED" ? "Confirm your service." : guideLengths.length > 0 ? "Choose your length." : "Choose your option."}</p>
                                {guides?.sizeGuideEnabled && selectedSizeGuide?.imageUrl && <button type="button" onClick={() => setShowSizeGuide(true)} className={`${textLink} min-h-11`}>Size guide</button>}
                            </div>
                            <button type="button" onClick={closeModal} className={`${focus} absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center sm:right-3 sm:top-3`} aria-label="Close">
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {subcategory.lengthGuideNoteEnabled && subcategory.lengthGuideNote && (
                                <p className="border-b border-[#D9BE93] bg-[#FBF6EE] px-4 py-3 text-base leading-[1.4] text-[#503A30] sm:px-7">{subcategory.lengthGuideNote}</p>
                            )}

                            {selectedItem.pricingMode === "FIXED" && (
                                <div className="px-4 py-5 sm:px-7">
                                    <p className="flex items-baseline justify-between gap-4 text-[17px]">
                                        <span>Price</span>
                                        <span className="text-2xl font-semibold text-[#8F5E15]">{formatPrice(modalQuote ? modalQuote.servicePriceCents / 100 : selectedItem.price)}</span>
                                    </p>
                                    {quoteError && <p role="alert" className="mt-3 text-base text-red-700">{quoteError}</p>}
                                </div>
                            )}

                            {selectedItem.foundationChoicesEnabled && (
                                <fieldset className="border-b border-[#D9BE93]">
                                    <legend className="px-4 pb-2 pt-3 text-base text-[#503A30] sm:px-7">Choose your braid foundation.</legend>
                                    {([["REGULAR", "Regular"], ["KNOTLESS", "Knotless"]] as const).map(([value, label]) => (
                                        <label key={value} className={`${choiceRow} min-h-12 gap-3.5 px-4 last:border-b-0 sm:px-7`}>
                                            <input type="radio" name="foundation" value={value} checked={selectedFoundation === value} onChange={() => setSelectedFoundation(value)} className="peer sr-only" />
                                            <RadioDot />
                                            <span className="flex-1">{label}</span>
                                            {value === "KNOTLESS" && <span className="text-[#64483C]">{selectedItem.knotlessPricingMode === "SEPARATE" ? "Own prices" : `+${formatPrice(selectedItem.knotlessPriceAdjustment || "0")}`}</span>}
                                        </label>
                                    ))}
                                </fieldset>
                            )}

                            {lengthOptions.length > 0 && (
                                <div className="flex">
                                    {drawnLength && (
                                        <div className="flex w-[132px] shrink-0 items-center justify-center bg-[#F6EFE5] p-2 sm:w-[236px] sm:p-4">
                                            <svg
                                                viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`}
                                                className="max-h-[320px] w-full sm:max-h-[414px]"
                                                role="img"
                                                aria-label={selectedGuideLength ? `Drawing of hair at ${lengthLabel(selectedLengthOption?.name).toLowerCase()} length` : "Drawing of hair from behind"}
                                            >
                                                <HairFigure length={drawnLength} />
                                                {selectedGuideLength && <line x1="6" x2="354" y1={selectedGuideLength.y} y2={selectedGuideLength.y} stroke="#8F5E15" strokeWidth="4" strokeDasharray="10 7" />}
                                            </svg>
                                        </div>
                                    )}
                                    <div role="radiogroup" aria-label={guideLengths.length > 0 ? "Length" : "Option"} className="min-w-0 flex-1">
                                        {lengthOptions.map((option, index) => {
                                            const optionKey = option.id?.toString() ?? `option-${index}`;
                                            return (
                                                <label key={optionKey} className={`${choiceRow} min-h-12 gap-2.5 px-3.5 last:border-b-0 sm:min-h-16 sm:gap-3.5 sm:px-6`}>
                                                    <input
                                                        type="radio"
                                                        name="length"
                                                        value={optionKey}
                                                        checked={selectedLength === optionKey}
                                                        onChange={() => {
                                                            setSelectedLength(optionKey);
                                                            if (selectedItem.hairTextures?.length) {
                                                                setSelectedTexture((prev) => prev ?? selectedItem.hairTextures?.[0] ?? null);
                                                            }
                                                        }}
                                                        className="peer sr-only"
                                                    />
                                                    <RadioDot />
                                                    <span className="min-w-0 flex-1">{lengthLabel(option.name)}</span>
                                                    {option.price && <span className="font-semibold">{formatPrice(optionPrice(selectedItem, option, selectedFoundation))}</span>}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {selectedItem.hairTextures?.length ? (
                                <div className="border-t border-[#D9BE93] px-4 py-3 sm:px-7">
                                    <label className="block text-base text-[#503A30]" htmlFor="hair-texture">Human hair texture</label>
                                    <select id="hair-texture" value={selectedTexture ?? ""} onChange={(event) => setSelectedTexture(event.target.value || null)} className={`${focus} mt-1.5 min-h-12 w-full border border-[#D9BE93] bg-white px-3 text-[17px]`}>
                                        {selectedItem.hairTextures.map(texture => <option key={texture} value={texture}>{texture}</option>)}
                                    </select>
                                </div>
                            ) : null}

                            {selectedLengthOption && (loadingAddOns || availableAddOns.length > 0) && (
                                <div className="border-t border-[#D9BE93]" role="group" aria-label="Add-ons">
                                    {availableAddOns.length === 0 && <p className="flex min-h-14 items-center px-4 text-base text-[#64483C] sm:min-h-16 sm:px-7">Loading add-ons…</p>}
                                    {availableAddOns.map(addOn => (
                                        <label key={addOn.id} className={`${choiceRow} min-h-14 gap-3.5 px-4 py-2 last:border-b-0 sm:min-h-16 sm:px-7`}>
                                            <input
                                                type="checkbox"
                                                checked={selectedAddOnIds.includes(addOn.id)}
                                                onChange={event => setSelectedAddOnIds(current => event.target.checked ? [...current, addOn.id] : current.filter(id => id !== addOn.id))}
                                                className="peer sr-only"
                                            />
                                            <span className="flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#64483C] text-white peer-checked:border-[#2C1810] peer-checked:bg-[#2C1810]" aria-hidden="true"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                                            <span className="min-w-0 flex-1 leading-[1.3]">
                                                {addOn.name} <span className="text-[#64483C]">(optional)</span>
                                                {addOn.description && <span className="block text-[15px] text-[#64483C]">{addOn.description}</span>}
                                            </span>
                                            <span className="font-semibold">{addOn.pricingMode === "STARTING_AT" ? "from " : ""}{formatPrice(addOn.priceCents / 100)}</span>
                                        </label>
                                    ))}
                                    {selectedAddOns.some(addOn => addOn.confirmationRequired) && <p className="px-4 pb-3 pt-2 text-[15px] text-[#64483C] sm:px-7">The salon confirms starting prices before your appointment.</p>}
                                </div>
                            )}
                        </div>

                        <div className="shrink-0 border-t border-[#D9BE93] px-4 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-[18px]">
                            <button
                                type="button"
                                disabled={!selectedLength || (selectedItem.foundationChoicesEnabled ? !selectedFoundation : false) || (selectedItem.hairTextures?.length ? !selectedTexture : false) || (selectedItem.pricingMode === "FIXED" && (!modalQuote || quoteLoading))}
                                onClick={handleModalSelect}
                                className={`${darkButton} min-h-[52px] w-full text-[17px] disabled:cursor-not-allowed disabled:bg-[#EBE3DA] disabled:text-[#64483C]`}
                            >
                                Book now{selectedItem.pricingMode === "FIXED"
                                    ? modalQuote ? `, ${formatPrice(modalQuote.servicePriceCents / 100)}` : ""
                                    : selectedLengthOption?.price ? `, ${totalPrefix}${formatPrice(optionPrice(selectedItem, selectedLengthOption, selectedFoundation) + addOnTotal)}` : ""}
                            </button>
                            <p className="mt-2 text-center text-[15px] leading-[1.4] text-[#64483C]">
                                {selectedItem.pricingMode !== "FIXED"
                                    ? depositNote
                                    : modalQuote
                                        ? `${formatPrice(modalQuote.depositCents / 100)} due today, ${formatPrice(modalQuote.remainingBalanceCents / 100)} later`
                                        : quoteLoading ? "Confirming your deposit…" : "Deposit required"}
                            </p>
                        </div>
                        {showSizeGuide && selectedSizeGuide && <SizeGuideOverlay profile={selectedSizeGuide} onClose={() => setShowSizeGuide(false)} cover />}
                    </div>
                </div>
            )}
        </div>
    );
}
