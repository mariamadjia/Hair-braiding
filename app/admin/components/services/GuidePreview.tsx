"use client";

import { createPortal } from "react-dom";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import CompareSizes from "@/components/CompareSizes";
import type { ComparedSize } from "@/lib/guides";

// The booking page's own letters, so the preview looks the way customers see it.
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: "500", preload: false });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false });

/** Compare sizes as customers see it, on top of the Guides window. */
export default function GuidePreview({ sizes, saved, onClose }: { sizes: ComparedSize[]; saved: boolean; onClose: () => void }) {
    return createPortal(
        <div className={`${cormorant.variable} ${figtree.variable} relative z-[110] font-[family-name:var(--font-figtree)] text-[#2A2523] lining-nums`}>
            <CompareSizes sizes={sizes} note={`This is what customers will see${saved ? "" : ", but it isn’t saved yet"}. Each style shows only its own sizes, with prices.`} onClose={onClose} />
        </div>,
        document.body,
    );
}
