"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";

import type { BookingCategory, BookingSubcategory, BookingItem, BookingAddOn } from "@/lib/booking-types";
import Navbar from "@/components/Navbar";
import HelpLine from "@/components/HelpLine";
import SmartImage from "@/components/SmartImage";
import HairFigure from "@/components/HairFigure";
import SizeGuideOverlay from "@/components/SizeGuideOverlay";
import { darkButton, darkRowButton, focus, lineButton, priceText, serif, textLink } from "@/lib/booking-styles";
import { guideKeyForSize, useGuideSettings } from "@/lib/guides";
import { FIGURE_HEIGHT, FIGURE_WIDTH, findGuideLength } from "@/lib/length-guide";
import type { BookingChoice } from "@/lib/price-table";
import { itemPriceRangeLabel } from "@/lib/pricing-ranges";
import { serviceName } from "@/lib/service-cards";
import { choiceCount, choiceIntro, lengthLabel, sizeTitle, styleTitle } from "@/lib/style-rows";
import { formatPrice, sortLengthOptionsByPrice } from "@/lib/utils/price";
import { toProxyUrl } from "@/lib/utils/image";
import { API_BASE_URL } from "@/lib/config/api";

const choiceRow = "flex cursor-pointer items-center border-b border-[#E6E2DF] text-[17px] transition-colors has-[:checked]:bg-[#F7F5F3] has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-3 has-[:focus-visible]:outline-[#2C1810]";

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
    return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[#5F5854] bg-white peer-checked:border-[#2C1810] peer-checked:bg-[#2C1810] peer-checked:shadow-[inset_0_0_0_3px_#fff]" aria-hidden="true" />;
}

function SizeRow({ item, onPhotos, onBook }: { item: BookingItem; onPhotos: () => void; onBook: () => void }) {
    const name = styleTitle(item.name).replace(/(\w)\(/g, "$1 (");
    const photos = item.sizePhotos?.length ?? 0;
    const count = choiceCount(item);

    return (
        <article className="flex flex-col gap-3 border border-[#E6E2DF] bg-white p-4 transition-colors hover:border-[#BDB5AF] sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:py-6">
            <div className="min-w-0">
                <h2 className={`${serif} text-[27px] !leading-[1.05] sm:text-[32px]`}>{name}</h2>
                <p className="mt-1.5 text-base text-[#5F5854] sm:text-[17px]">
                    <span className={priceText}>{itemPriceRangeLabel(item) ?? formatPrice(item.price)}</span>
                    {count && <> • {count}</>}
                </p>
            </div>
            <div className="flex shrink-0 justify-end gap-2.5 sm:gap-3">
                {photos > 0 && (
                    <button type="button" onClick={onPhotos} className={lineButton}>
                        View photo{photos === 1 ? "" : "s"} <span className="sr-only">of {name}</span>
                    </button>
                )}
                <button type="button" onClick={onBook} className={darkRowButton}>
                    Book now <span className="sr-only">{name}</span>
                </button>
            </div>
        </article>
    );
}

/** Nothing is chosen yet, except a length the client already tapped on the pricing page. */
function firstLength(item: BookingItem | undefined, choice: BookingChoice): string | null {
    if (!item?.lengthOptions?.length) return "__fixed__";
    const option = item.lengthOptions.find(option => choice.option ? option.id?.toString() === choice.option : Boolean(choice.length) && lengthLabel(option.name) === choice.length);
    return option?.id?.toString() ?? null;
}

export default function SubcategoryPageClient({ category, subcategory, choice = {} }: { category: BookingCategory; subcategory: BookingSubcategory; choice?: BookingChoice }) {
    const router = useRouter();
    const items = sortItemsBySize(subcategory.items ?? []);
    // A price tapped on the pricing page opens its size straight away.
    const chosenIndex = choice.service ? items.findIndex(item => item.id?.toString() === choice.service) : -1;
    const chosenItem = items[chosenIndex];

    const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(chosenItem ? chosenIndex : null);
    const [selectedLength, setSelectedLength] = useState<string | null>(chosenItem ? firstLength(chosenItem, choice) : null);
    const [photoItemIndex, setPhotoItemIndex] = useState<number | null>(null);
    const [photoImageIndex, setPhotoImageIndex] = useState(0);
    const [selectedTexture, setSelectedTexture] = useState<string | null>(chosenItem?.hairTextures?.[0] ?? null);
    const [selectedFoundation, setSelectedFoundation] = useState<"REGULAR" | "KNOTLESS" | null>(null);
    const [showSizeGuide, setShowSizeGuide] = useState(false);
    const guides = useGuideSettings();
    const [availableAddOns, setAvailableAddOns] = useState<BookingAddOn[]>([]);
    const [selectedAddOnIds, setSelectedAddOnIds] = useState<number[]>([]);
    const [loadingAddOns, setLoadingAddOns] = useState(false);
    const [modalQuote, setModalQuote] = useState<ModalQuote | null>(null);
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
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
    const intro = choiceIntro(items);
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
        setSelectedLength(firstLength(item, choice));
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
        <div className="font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums">
            <Navbar />
            <main className="min-h-[calc(100dvh-62px)] bg-white">
                <header className="mx-auto w-full max-w-[1104px] px-4 pb-3.5 pt-1.5 text-center sm:px-8 sm:pb-8 sm:pt-6">
                    <Link href={`/booking/${category.slug}`} className={`${focus} inline-flex min-h-11 items-center gap-1 font-semibold text-[#2A2523] hover:text-[#5F5854]`}>
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        All {serviceName(category.name).toLowerCase()}
                    </Link>
                    {heroImage && (
                        <SmartImage
                            src={heroImage}
                            alt={`${title} hairstyle`}
                            width={600}
                            height={800}
                            sizes="(max-width: 639px) 120px, 200px"
                            preload
                            className="mx-auto mb-4 mt-1.5 h-[150px] w-[120px] bg-[#F1EEEB] object-cover object-[50%_25%] sm:mb-6 sm:mt-3 sm:h-[250px] sm:w-[200px]"
                        />
                    )}
                    <h1 className={`${serif} ${title.length > 16 ? "text-[32px]" : "text-[38px]"} text-balance leading-[1.05] sm:text-[52px] lg:text-[64px]`}>{title}</h1>
                    {intro && <p className="mt-1.5 text-base text-[#5F5854] sm:mt-3 sm:text-[19px]">{intro}</p>}
                </header>

                <section aria-label="Sizes" className="mx-auto w-full flex max-w-[904px] flex-col gap-2.5 px-4 sm:gap-4 sm:px-8">
                    {items.map((item, index) => (
                        <SizeRow
                            key={item.id ?? `${item.name}-${index}`}
                            item={item}
                            onPhotos={() => openPhotoModal(index)}
                            onBook={() => openModalForItem(index)}
                        />
                    ))}
                </section>
                <HelpLine />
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
                        <div className="relative aspect-[3/4] max-h-[calc(100dvh-9rem)] w-full overflow-hidden bg-[#F1EEEB]">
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
                            <p className="whitespace-pre-line px-5 py-4 text-base text-[#5F5854]">{photoItem.description}</p>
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
                        <div className="relative shrink-0 border-b border-[#E6E2DF] px-4 pb-1 pt-3 sm:px-7 sm:pb-3 sm:pt-[22px]">
                            <h2 id="options-modal-title" className={`${serif} pr-11 text-[28px] !leading-[1.05] sm:text-4xl`}>{sizeTitle(selectedItem, subcategory.name)}</h2>
                            {selectedItem.description && <p className="mt-1 whitespace-pre-line text-base text-[#5F5854]">{selectedItem.description}</p>}
                            <div className="flex min-h-11 flex-wrap items-center gap-x-[18px]">
                                <p className="text-base text-[#5F5854]">{selectedItem.pricingMode === "FIXED" ? "Confirm your service." : guideLengths.length > 0 ? "Choose your length." : "Choose your option."}</p>
                                {guides?.sizeGuideEnabled && selectedSizeGuide?.imageUrl && <button type="button" onClick={() => setShowSizeGuide(true)} className={textLink}>Size guide</button>}
                            </div>
                            <button type="button" onClick={closeModal} className={`${focus} absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center sm:right-3 sm:top-3`} aria-label="Close">
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {subcategory.lengthGuideNoteEnabled && subcategory.lengthGuideNote && (
                                <p className="border-b border-[#E6E2DF] bg-[#F7F5F3] px-4 py-3 text-base leading-[1.4] text-[#5F5854] sm:px-7">{subcategory.lengthGuideNote}</p>
                            )}

                            {selectedItem.pricingMode === "FIXED" && (
                                <div className="px-4 py-5 sm:px-7">
                                    <p className="flex items-baseline justify-between gap-4 text-[17px]">
                                        <span>Price</span>
                                        <span className="text-2xl font-semibold text-[#2A2523]">{formatPrice(modalQuote ? modalQuote.servicePriceCents / 100 : selectedItem.price)}</span>
                                    </p>
                                    {quoteError && <p role="alert" className="mt-3 text-base text-red-700">{quoteError}</p>}
                                </div>
                            )}

                            {selectedItem.foundationChoicesEnabled && (
                                <fieldset className="border-b border-[#E6E2DF]">
                                    <legend className="px-4 pb-2 pt-3 text-base text-[#5F5854] sm:px-7">Choose your braid foundation.</legend>
                                    {([["REGULAR", "Regular"], ["KNOTLESS", "Knotless"]] as const).map(([value, label]) => (
                                        <label key={value} className={`${choiceRow} min-h-12 gap-3.5 px-4 last:border-b-0 sm:px-7`}>
                                            <input type="radio" name="foundation" value={value} checked={selectedFoundation === value} onChange={() => setSelectedFoundation(value)} className="peer sr-only" />
                                            <RadioDot />
                                            <span className="flex-1">{label}</span>
                                            {value === "KNOTLESS" && <span className="text-[#5F5854]">{selectedItem.knotlessPricingMode === "SEPARATE" ? "Own prices" : `+${formatPrice(selectedItem.knotlessPriceAdjustment || "0")}`}</span>}
                                        </label>
                                    ))}
                                </fieldset>
                            )}

                            {lengthOptions.length > 0 && (
                                <div className="flex">
                                    {drawnLength && (
                                        <div className="flex w-[132px] shrink-0 items-center justify-center bg-[#F4F1EE] p-2 sm:w-[236px] sm:p-4">
                                            <svg
                                                viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`}
                                                className="max-h-[320px] w-full sm:max-h-[414px]"
                                                role="img"
                                                aria-label={selectedGuideLength ? `Drawing of hair at ${lengthLabel(selectedLengthOption?.name).toLowerCase()} length` : "Drawing of hair from behind"}
                                            >
                                                <HairFigure length={drawnLength} />
                                                {selectedGuideLength && <line x1="6" x2="354" y1={selectedGuideLength.y} y2={selectedGuideLength.y} stroke="#2A2523" strokeWidth="4" strokeDasharray="10 7" />}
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
                                <div className="border-t border-[#E6E2DF] px-4 py-3 sm:px-7">
                                    <label className="block text-base text-[#5F5854]" htmlFor="hair-texture">Human hair texture</label>
                                    <select id="hair-texture" value={selectedTexture ?? ""} onChange={(event) => setSelectedTexture(event.target.value || null)} className={`${focus} mt-1.5 min-h-12 w-full border border-[#E6E2DF] bg-white px-3 text-[17px]`}>
                                        {selectedItem.hairTextures.map(texture => <option key={texture} value={texture}>{texture}</option>)}
                                    </select>
                                </div>
                            ) : null}

                            {selectedLengthOption && (loadingAddOns || availableAddOns.length > 0) && (
                                <div className="border-t border-[#E6E2DF]" role="group" aria-label="Add-ons">
                                    {availableAddOns.length === 0 && <p className="flex min-h-14 items-center px-4 text-base text-[#5F5854] sm:min-h-16 sm:px-7">Loading add-ons…</p>}
                                    {availableAddOns.map(addOn => (
                                        <label key={addOn.id} className={`${choiceRow} min-h-14 gap-3.5 px-4 py-2 last:border-b-0 sm:min-h-16 sm:px-7`}>
                                            <input
                                                type="checkbox"
                                                checked={selectedAddOnIds.includes(addOn.id)}
                                                onChange={event => setSelectedAddOnIds(current => event.target.checked ? [...current, addOn.id] : current.filter(id => id !== addOn.id))}
                                                className="peer sr-only"
                                            />
                                            <span className="flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#5F5854] text-white peer-checked:border-[#2C1810] peer-checked:bg-[#2C1810]" aria-hidden="true"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                                            <span className="min-w-0 flex-1 leading-[1.3]">
                                                {addOn.name} <span className="text-[#5F5854]">(optional)</span>
                                                {addOn.description && <span className="block text-[15px] text-[#5F5854]">{addOn.description}</span>}
                                            </span>
                                            <span className="font-semibold">{addOn.pricingMode === "STARTING_AT" ? "from " : ""}{formatPrice(addOn.priceCents / 100)}</span>
                                        </label>
                                    ))}
                                    {selectedAddOns.some(addOn => addOn.confirmationRequired) && <p className="px-4 pb-3 pt-2 text-[15px] text-[#5F5854] sm:px-7">The salon confirms starting prices before your appointment.</p>}
                                </div>
                            )}
                        </div>

                        <div className="shrink-0 border-t border-[#E6E2DF] px-4 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-[18px]">
                            <button
                                type="button"
                                disabled={!selectedLength || (selectedItem.foundationChoicesEnabled ? !selectedFoundation : false) || (selectedItem.hairTextures?.length ? !selectedTexture : false) || (selectedItem.pricingMode === "FIXED" && (!modalQuote || quoteLoading))}
                                onClick={handleModalSelect}
                                className={`${darkButton} min-h-[52px] w-full text-[17px] disabled:cursor-not-allowed disabled:bg-[#F0EDEA] disabled:text-[#5F5854]`}
                            >
                                Book now{selectedItem.pricingMode === "FIXED"
                                    ? modalQuote ? `, ${formatPrice(modalQuote.servicePriceCents / 100)}` : ""
                                    : selectedLengthOption?.price ? `, ${totalPrefix}${formatPrice(optionPrice(selectedItem, selectedLengthOption, selectedFoundation) + addOnTotal)}` : ""}
                            </button>
                            <p className="mt-2 text-center text-[15px] leading-[1.4] text-[#5F5854]">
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
