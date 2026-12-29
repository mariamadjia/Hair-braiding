"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Figtree } from "next/font/google";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import BookingCalendar from "@/components/BookingCalendar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Navbar from "@/components/Navbar";
import FooterWrapper from "@/components/FooterWrapper";
import { API_BASE_URL } from "@/lib/config/api";
import { toProxyUrl } from "@/lib/utils/image";

// Larger screens use the same lettering as the photo viewer: capitals for titles, this plain font for prices and forms.
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

type AuthoritativeService = {
    id: number;
    name: string;
    price?: string;
    pricingMode?: "FIXED" | "BY_LENGTH";
    description?: string;
    image?: string;
    sizePhotos?: string[];
    subcategoryName?: string;
    hairTextures?: string[];
    foundationChoicesEnabled?: boolean;
    knotlessPriceAdjustment?: string;
    knotlessPricingMode?: "ADJUSTMENT" | "SEPARATE";
    lengthOptions?: Array<{ id: number; name?: string; price?: string; knotlessPrice?: string; imageUrl?: string }>;
};
type BookingQuote = {
    servicePrice: string;
    servicePriceCents: number;
    depositCents: number;
    remainingBalanceCents: number;
    quoteToken: string;
    expiresAt: string;
    basePriceCents: number;
    addOnTotalCents: number;
    addOns: Array<{ id: number; name: string; pricingMode: "FIXED" | "STARTING_AT"; advertisedPriceCents: number; chargedPriceCents: number; confirmationRequired: boolean }>;
};

function CheckoutContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [selectedTime, setSelectedTime] = useState<string | null>(null);
    const [authoritativeService, setAuthoritativeService] = useState<AuthoritativeService | null>(null);
    const [serviceLoading, setServiceLoading] = useState(true);
    const [serviceError, setServiceError] = useState<string | null>(null);
    const [quote, setQuote] = useState<BookingQuote | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const [bookingStep, setBookingStep] = useState<"date" | "time" | "details" | "payment" | "success">("date");

    const categorySlug = searchParams.get("categorySlug") || "";
    const subcategorySlug = searchParams.get("subcategorySlug") || "";
    const serviceIdParam = searchParams.get("serviceId");
    const serviceId = serviceIdParam && /^\d+$/.test(serviceIdParam) ? Number(serviceIdParam) : undefined;
    const lengthOptionIdParam = searchParams.get("lengthOptionId");
    const lengthOptionId = lengthOptionIdParam && /^\d+$/.test(lengthOptionIdParam) ? Number(lengthOptionIdParam) : undefined;
    const addOnIds = (searchParams.get("addOns") || "").split(",").filter(value => /^\d+$/.test(value)).map(Number);
    const addOnIdsKey = addOnIds.join(",");
    const selectedOption = authoritativeService?.lengthOptions?.find(option => option.id === lengthOptionId);
    const styleName = authoritativeService?.subcategoryName || authoritativeService?.name || "Service";
    const serviceName = authoritativeService?.name || "";
    const lengthLabel = selectedOption?.name || "";
    const foundation = searchParams.get("foundation") || "";
    const basePrice = foundation === "KNOTLESS" && authoritativeService?.knotlessPricingMode === "SEPARATE"
        ? selectedOption?.knotlessPrice || ""
        : selectedOption?.price || authoritativeService?.price || "";
    const fallbackPrice = foundation === "KNOTLESS" && authoritativeService?.knotlessPricingMode !== "SEPARATE"
        ? String(Number(basePrice.replace(/[^0-9.]/g, "")) + Number((authoritativeService?.knotlessPriceAdjustment || "0").replace(/[^0-9.]/g, "")))
        : basePrice;
    const price = quote?.servicePrice ?? fallbackPrice;
    const texture = searchParams.get("texture") || "";
    const image = toProxyUrl(
        selectedOption?.imageUrl
        || authoritativeService?.sizePhotos?.[0]
        || authoritativeService?.image
        || searchParams.get("image")
        || ""
    );
    const numericPrice = quote ? quote.servicePriceCents / 100 : 0;
    const depositAmountCents = quote?.depositCents ?? 0;
    const depositAmount = depositAmountCents / 100;
    const remainingBalance = (quote?.remainingBalanceCents ?? 0) / 100;
    const formatCurrency = (value: number) => `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
    const dayLabel = selectedDate?.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) || "";
    const totalSteps = depositAmountCents > 0 ? 3 : 2;
    const stepNumber = bookingStep === "details" ? 2 : bookingStep === "payment" ? 3 : 1;
    const heading = {
        date: "Choose a day and time",
        time: "Choose a day and time",
        details: "Your details",
        payment: "Pay your deposit",
        success: "Your appointment",
    }[bookingStep];
    // On computers this step fills the screen, and the photo grows to match the calendar.
    const choosingTime = bookingStep === "date" || bookingStep === "time";
    const headingRef = useRef<HTMLHeadingElement>(null);
    const previousHeading = useRef(heading);

    // Each new step starts at the top of the page.
    useEffect(() => {
        if (previousHeading.current === heading) return;
        previousHeading.current = heading;
        window.scrollTo({ top: 0 });
        headingRef.current?.focus({ preventScroll: true });
    }, [heading]);

    const changeService = () => {
        if (categorySlug && subcategorySlug) {
            router.push(`/booking/${categorySlug}/${subcategorySlug}`);
        } else {
            router.back();
        }
    };

    useEffect(() => {
        if (!serviceId) {
            setServiceError("This checkout link does not contain a valid service.");
            setServiceLoading(false);
            return;
        }
        const controller = new AbortController();
        fetch(`${API_BASE_URL}/api/services/${serviceId}`, { signal: controller.signal })
            .then(response => response.ok ? response.json() : Promise.reject(new Error("Service unavailable")))
            .then(service => {
                const optionIsRequired = Boolean(lengthOptionId);
                const optionExists = service.lengthOptions?.some((option: { id: number }) => option.id === lengthOptionId);
                if (service.pricingMode === "BY_LENGTH" && !optionIsRequired) throw new Error("Choose a length before checking out.");
                if (service.pricingMode === "FIXED" && optionIsRequired) throw new Error("This service does not use a length option.");
                if (optionIsRequired && !optionExists) throw new Error("The selected length is no longer available.");
                if (service.foundationChoicesEnabled && !["REGULAR", "KNOTLESS"].includes(foundation)) throw new Error("Choose a braid foundation before checking out.");
                if (!service.foundationChoicesEnabled && foundation) throw new Error("This service does not offer braid foundation choices.");
                setAuthoritativeService(service);
            })
            .catch(error => {
                if (error instanceof DOMException && error.name === "AbortError") return;
                console.error("Unable to load authoritative service details", error);
                setServiceError(error instanceof Error ? error.message : "This service is unavailable.");
            })
            .finally(() => setServiceLoading(false));
        return () => controller.abort();
    }, [serviceId, lengthOptionId, foundation]);

    useEffect(() => {
        if (!authoritativeService || !serviceId) return;
        const controller = new AbortController();
        setQuoteLoading(true);
        setQuote(null);
        fetch("/api/booking/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ serviceId, lengthOptionId: lengthOptionId ?? null, foundation: foundation || null, addOnIds }),
            signal: controller.signal,
        }).then(async response => {
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || payload.message || "Unable to confirm the current price.");
            setQuote(payload);
        }).catch(error => {
            if (error instanceof DOMException && error.name === "AbortError") return;
            setServiceError(error instanceof Error ? error.message : "Unable to confirm the current price.");
        }).finally(() => setQuoteLoading(false));
        return () => controller.abort();
    }, [authoritativeService, serviceId, lengthOptionId, foundation, addOnIdsKey]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Escape closes an open window (such as the policies) before it leaves the page.
            if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) {
                router.back();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [router]);

    if (serviceLoading || quoteLoading) return <><Navbar /><main className="flex min-h-[65vh] items-center justify-center bg-[#F6F5F1]"><LoadingSpinner /></main><FooterWrapper /></>;
    if (serviceError || !authoritativeService || !quote) return <><Navbar /><main className="flex min-h-[65vh] items-center justify-center bg-[#F6F5F1] px-6"><div role="alert" className="max-w-lg rounded-xl border border-red-200 bg-white p-8 text-center"><AlertCircle className="mx-auto mb-3 h-7 w-7 text-red-600" /><h1 className="font-serif text-2xl">Service unavailable</h1><p className="mt-2 text-sm text-neutral-600">{serviceError || "Unable to confirm the current price."}</p><Button className="mt-6" onClick={() => router.back()}>Choose another service</Button></div></main><FooterWrapper /></>;

    return (
        <>
            <Navbar />
            <main className={`${figtree.variable} min-h-[70vh] bg-[#F6F5F1] pb-16 pt-5 text-[#2C1810] md:pb-24 md:pt-8 lg:pb-10 md:font-[family-name:var(--font-figtree)]`}>
                <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-8 xl:max-w-[1240px]">
                    <div className="mb-4 md:mb-6">
                        {bookingStep !== "success" && <p className="mb-1 text-base text-[#5F5854] md:font-[family-name:var(--font-dm-mono)]">Step {stepNumber} of {totalSteps}</p>}
                        <h1 ref={headingRef} tabIndex={-1} className="font-[family-name:var(--font-playfair)] text-[30px] font-normal leading-[1.15] outline-none md:text-[40px] xl:text-[46px] md:font-[family-name:var(--font-forum)] md:uppercase md:tracking-[0.03em]">
                            {heading}
                        </h1>
                    </div>

                    <div className={`grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_350px] ${choosingTime ? "lg:min-h-[min(calc(100dvh-245px),760px)] lg:items-stretch" : ""}`}>
                        <section aria-label="Your booking" className={`border border-[#D9CCC3] bg-white lg:col-start-2 lg:row-start-1 lg:p-6 xl:p-7 ${choosingTime ? "lg:flex lg:flex-col" : "lg:sticky lg:top-24"}`}>
                            <div className={`flex items-center gap-3.5 p-3 lg:flex-col lg:items-stretch lg:p-0 ${choosingTime ? "lg:flex-1" : ""}`}>
                                {image && (
                                    <div className={`relative h-[76px] w-16 flex-shrink-0 lg:w-full ${choosingTime ? "lg:h-auto lg:min-h-[180px] lg:flex-1" : "lg:h-[240px]"}`}>
                                        <img
                                            src={image}
                                            alt={styleName}
                                            className="absolute inset-0 h-full w-full object-cover object-[50%_22%]"
                                            onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }}
                                        />
                                    </div>
                                )}
                                <div className="min-w-0 lg:flex lg:flex-wrap lg:items-end lg:justify-between lg:gap-x-3">
                                    <div className="min-w-0">
                                        <h2 className="font-[family-name:var(--font-playfair)] text-[22px] leading-tight lg:text-2xl xl:text-[28px] md:font-[family-name:var(--font-forum)] md:uppercase md:tracking-[0.03em]">{styleName}</h2>
                                        <p className="mt-0.5 text-base text-[#5F5854] md:font-[family-name:var(--font-dm-mono)]">{[serviceName !== styleName && serviceName, lengthLabel].filter(Boolean).join(", ")}</p>
                                    </div>
                                    {bookingStep !== "success" && (
                                        <button
                                            type="button"
                                            onClick={changeService}
                                            className="min-h-8 text-base text-[#4D4540] md:font-[family-name:var(--font-dm-mono)] md:text-[14px] md:font-medium md:uppercase md:tracking-[0.08em] underline decoration-1 underline-offset-4 hover:text-[#2C1810] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C1810]"
                                        >
                                            Change style
                                        </button>
                                    )}
                                </div>
                            </div>

                            <dl className="border-t border-[#D9CCC3] px-4 py-2 text-[17px] xl:text-[19px] lg:mt-2 lg:border-t-0 lg:p-0 [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:py-1 lg:[&>div]:py-[7px] [&_dd]:text-right [&_dt]:text-[#5F5854]" aria-live="polite">
                                <div className="lg:hidden!">
                                    <dt>Day and time</dt>
                                    <dd className={dayLabel ? "font-semibold" : "text-[#5F5854]"}>{dayLabel ? [dayLabel, selectedTime].filter(Boolean).join(", ") : "Not chosen"}</dd>
                                </div>
                                <div className="max-lg:hidden!">
                                    <dt>Day</dt>
                                    <dd className={dayLabel ? "font-semibold" : "text-[#5F5854]"}>{dayLabel || "Not chosen"}</dd>
                                </div>
                                <div className="max-lg:hidden!">
                                    <dt>Time</dt>
                                    <dd className={selectedTime ? "font-semibold" : "text-[#5F5854]"}>{selectedTime || "Not chosen"}</dd>
                                </div>
                                {quote.addOns?.map(addOn => (
                                    <div key={addOn.id}>
                                        <dt>{addOn.name}{addOn.confirmationRequired ? " (confirmed later)" : ""}</dt>
                                        <dd className="whitespace-nowrap font-semibold">{addOn.pricingMode === "STARTING_AT" ? "From " : "+"}{formatCurrency(addOn.advertisedPriceCents / 100)}</dd>
                                    </div>
                                ))}
                                <div>
                                    <dt>Total</dt>
                                    <dd className="font-semibold">{formatCurrency(numericPrice)}</dd>
                                </div>
                                <div className="-mx-2.5 bg-[#F3EAE2] px-2.5 py-[7px]! font-semibold lg:py-2.5!">
                                    <dt className="text-[#2C1810]!">Deposit</dt>
                                    <dd>{formatCurrency(depositAmount)}</dd>
                                </div>
                                <div>
                                    <dt>Remaining</dt>
                                    <dd className="font-semibold">{formatCurrency(remainingBalance)}</dd>
                                </div>
                            </dl>
                        </section>

                        <BookingCalendar
                            className="min-w-0 lg:col-start-1 lg:row-start-1"
                            serviceName={styleName}
                            serviceSize={serviceName}
                            serviceLength={lengthLabel}
                            servicePrice={price}
                            serviceId={serviceId}
                            lengthOptionId={lengthOptionId}
                            selectedTexture={texture}
                            selectedFoundation={foundation}
                            depositAmountCents={depositAmountCents}
                            quoteToken={quote.quoteToken}
                            onDateSelected={setSelectedDate}
                            onTimeSelected={setSelectedTime}
                            onStepChange={setBookingStep}
                            onBookingComplete={() => undefined}
                        />
                    </div>
                </div>
            </main>

            <FooterWrapper />
        </>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-white flex items-center justify-center">
                <LoadingSpinner size="lg" />
            </div>
        }>
            <CheckoutContent />
        </Suspense>
    );
}
