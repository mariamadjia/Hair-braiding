"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, X } from "lucide-react";
import SmartImage from "@/components/SmartImage";
import { focus, serif } from "@/lib/booking-styles";
import { braidCountLabel, guideImageUrl, type ComparedSize } from "@/lib/guides";

const selectButton = `${focus} inline-flex min-h-12 items-center justify-center whitespace-nowrap bg-[#E8DACB] px-4 text-base font-semibold text-[#2C1810] transition-colors enabled:hover:bg-[#DCC9B5]`;

/**
 * The charts end with the size, its number of braids and what MB means, too small to read side by side.
 * Here the picture stops at the shoulders and the same words follow in readable letters, on the charts' own background.
 */
const headOnly = "aspect-[720/703] w-full object-cover object-top";

/** Every size with a guide picture, side by side. Without onBook it is a preview, and nothing can be booked. */
export default function CompareSizes<T extends ComparedSize>({ sizes, note, onBook, onClose }: { sizes: T[]; note?: string; onBook?: (size: T) => void; onClose: () => void }) {
    const [bigKey, setBigKey] = useState<string | null>(null);
    const panel = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const lastBig = useRef<string | null>(null);
    const latestClose = useRef(onClose);
    latestClose.current = onClose;
    const big = sizes.find(size => size.guideKey === bigKey);

    useEffect(() => {
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        panel.current?.focus();
        return () => { document.body.style.overflow = overflow; before?.focus(); };
    }, []);

    // Runs before the page's own keys, so Escape closes only what is on top.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault(); event.stopPropagation();
                if (bigKey) setBigKey(null); else latestClose.current();
            }
            if (event.key !== "Tab" || !panel.current) return;
            event.stopPropagation();
            const buttons = Array.from(panel.current.querySelectorAll<HTMLElement>("button:not([disabled])")).filter(button => button.offsetParent);
            const first = buttons[0], last = buttons[buttons.length - 1];
            const inside = panel.current.contains(document.activeElement) && document.activeElement !== panel.current;
            if (event.shiftKey ? !inside || document.activeElement === first : !inside || document.activeElement === last) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
        };
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
    }, [bigKey]);

    // Opening a picture and coming back keeps the keyboard where it was.
    useEffect(() => {
        if (bigKey) { lastBig.current = bigKey; panel.current?.focus(); }
        else if (lastBig.current) list.current?.querySelector<HTMLElement>(`[data-size="${lastBig.current}"]`)?.focus({ preventScroll: true });
    }, [bigKey]);

    const book = (size: T, className: string) => <button type="button" disabled={!onBook} onClick={() => onBook?.(size)} className={`${selectButton} ${className}`}>Select {size.name}</button>;
    const closeButton = <button type="button" onClick={onClose} className={`${focus} absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center sm:right-3 sm:top-3`} aria-label="Close"><X className="h-5 w-5" aria-hidden="true" /></button>;
    const noteLine = note && <p className="shrink-0 bg-[#EFF5FB] px-4 py-2.5 text-[15px] text-[#1F5A92] sm:px-7">{note}</p>;

    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#1C0E08]/60 sm:items-center sm:p-6" onClick={onClose}>
            <div
                ref={panel}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label={big ? `${big.name} size guide` : "Compare sizes"}
                onClick={event => event.stopPropagation()}
                className="relative flex max-h-[calc(100dvh-1rem)] w-full flex-col bg-white outline-none sm:max-h-full"
                style={{ "--sizes": sizes.length, "--sizes-tablet": Math.min(3, sizes.length), maxWidth: big ? "max(20rem, min(38rem, calc((100dvh - 12rem) * 0.8)))" : `max(30rem, ${sizes.length * 15.5}rem)` } as CSSProperties}
            >
                {/* Hidden, not removed, while one picture is big, so the list stays where it was scrolled. */}
                <div className={big ? "invisible absolute inset-0 -z-10 flex flex-col overflow-hidden" : "contents"}>
                    <div className="relative shrink-0 border-b border-[#E6E2DF] py-3 pl-4 pr-14 sm:px-7 sm:py-5">
                        <h2 className={`${serif} text-[28px] !leading-[1.05] sm:text-4xl`}>Compare sizes</h2>
                        <p className="mt-1 text-base leading-[1.4] text-[#5F5854]">From biggest braids to smallest. Tap a picture to see it bigger.</p>
                        {closeButton}
                    </div>
                    {noteLine}
                    <div ref={list} className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-x-3 gap-y-5 overflow-y-auto p-4 sm:grid-cols-[repeat(var(--sizes-tablet),minmax(0,1fr))] sm:gap-4 sm:px-7 sm:pb-7 sm:pt-5 lg:grid-cols-[repeat(var(--sizes),minmax(0,1fr))]">
                        {sizes.map(size => (
                            <article key={size.guideKey} className="flex min-w-0 flex-col">
                                <button type="button" data-size={size.guideKey} onClick={() => setBigKey(size.guideKey)} className={`${focus} block w-full mb-2 cursor-zoom-in bg-[#F7F5F3]`} aria-label={[size.name, braidCountLabel(size.guideKey), "See the picture bigger"].filter(Boolean).join(". ")}>
                                    <SmartImage src={guideImageUrl(size.imageUrl)} alt="" width={720} height={900} sizes="(max-width: 639px) 46vw, 260px" className={braidCountLabel(size.guideKey) ? headOnly : "aspect-[4/5] w-full object-contain"} />
                                    {braidCountLabel(size.guideKey) && <span className="block bg-[#1C0F0A] px-1 pb-3 pt-2 text-center text-white">
                                        <span className={`${serif} block text-[28px] leading-none`}>{size.name}</span>
                                        <span className="mt-1.5 block text-[15px] font-semibold leading-tight sm:text-base">{braidCountLabel(size.guideKey)}</span>
                                        <span className="mt-1 block text-[13px] leading-tight text-[#D8D0CA]">MB = middle braid</span>
                                    </span>}
                                </button>
                                                                {book(size, "mt-auto w-full")}
                            </article>
                        ))}
                    </div>
                </div>
                {big && <>
                    <div className="relative shrink-0 border-b border-[#E6E2DF] px-2 py-1.5 sm:px-5 sm:py-3">
                        <button type="button" onClick={() => setBigKey(null)} className={`${focus} inline-flex min-h-11 items-center gap-1 px-2 font-semibold`}><ChevronLeft className="h-4 w-4" aria-hidden="true" />All sizes</button>
                        {closeButton}
                    </div>
                    {noteLine}
                    <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7F5F3]">
                        <SmartImage src={guideImageUrl(big.imageUrl)} alt={`${big.name} size guide`} width={1440} height={1800} sizes="(max-width: 639px) 100vw, 608px" className="aspect-[4/5] w-full object-contain" />
                    </div>
                    <div className="shrink-0 px-4 py-3 sm:px-7 sm:py-4">{book(big, "w-full")}</div>
                </>}
            </div>
        </div>
    );
}
