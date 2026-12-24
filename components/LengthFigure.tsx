"use client";

import { useEffect, useRef, useState } from "react";
import { FIGURE_HEIGHT, FIGURE_WIDTH, findGuideLength, GUIDE_LENGTHS, spreadLabels } from "@/lib/length-guide";

const MIN_HEIGHT = 340;
const LABEL_GAP = 28;
const LEADER_WIDTH = 28;
const LABEL_WIDTH = 112;

const SKIN = "#9A6242";
const PLAIT = "#7A4A33";
// [x at the crown, x at the tips] for each braid.
const BRAIDS = [[115, 98], [128, 114.4], [141, 130.8], [154, 147.2], [167, 163.6], [180, 180], [193, 196.4], [206, 212.8], [219, 229.2], [232, 245.6], [245, 262]];

/** A figure seen from behind whose braids grow to the length the customer taps. */
export default function LengthFigure({ selectedLength }: { selectedLength?: string | null }) {
    const [active, setActive] = useState(() => findGuideLength(selectedLength) ?? findGuideLength("Mid-Back")!);
    const [height, setHeight] = useState(MIN_HEIGHT);
    const frameRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const frame = frameRef.current;
        if (!frame) return;
        const measure = () => {
            // Fit both ways, so a narrow screen makes the figure smaller and never thinner.
            const widthLimit = (frame.clientWidth - LEADER_WIDTH - LABEL_WIDTH) * FIGURE_HEIGHT / FIGURE_WIDTH;
            setHeight(Math.max(MIN_HEIGHT, Math.min(frame.clientHeight, widthLimit)));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(frame);
        return () => observer.disconnect();
    }, []);

    const scale = height / FIGURE_HEIGHT;
    const labelLeft = FIGURE_WIDTH * scale + LEADER_WIDTH;
    const labelCentres = spreadLabels(GUIDE_LENGTHS.map(length => length.y * scale), LABEL_GAP, height);
    const braidEnd = active.y - 7.75;

    return (
        <div ref={frameRef} className="flex max-h-[640px] min-h-[340px] w-full flex-1 items-center justify-center">
            <div role="group" aria-label="Hair lengths" className="relative shrink-0" style={{ height, width: labelLeft + LABEL_WIDTH }}>
                <svg viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`} width={FIGURE_WIDTH * scale} height={height} className="absolute left-0 top-0" aria-hidden="true">
                    <path d="M 180 170 L 210 170 L 210 222 C 219 240 252 244 279 254 C 309 262 321 284 330 306 C 337.5 340 339 400 339 470 L 339 556 C 339 612 321 650 282 666 L 273 640 C 294 626 304.5 600 303 556 L 301.5 450 C 300 400 295.5 370 279 345 L 180 345 Z M 180 170 L 150 170 L 150 222 C 141 240 108 244 81 254 C 51 262 39 284 30 306 C 22.5 340 21 400 21 470 L 21 556 C 21 612 39 650 78 666 L 87 640 C 66 626 55.5 600 57 556 L 58.5 450 C 60 400 64.5 370 81 345 L 180 345 Z" fill={SKIN} stroke={SKIN} strokeWidth="0.6" />
                    <path d="M 180 322 C 219 322 243 296 249 247 L 288 257 C 276 290 273 320 279 345 C 276 380 264 410 264 440 C 265.5 480 274.5 515 279 549.4 L 180 549.4 Z M 180 322 C 141 322 117 296 111 247 L 72 257 C 84 290 87 320 81 345 C 84 380 96 410 96 440 C 94.5 480 85.5 515 81 549.4 L 180 549.4 Z" fill="#E8D5C6" stroke="#E8D5C6" strokeWidth="0.6" />
                    <path d="M 180 549.4 L 279 549.4 C 291 590 291 630 283.5 680 L 270 764 L 180 764 Z M 180 549.4 L 81 549.4 C 69 590 69 630 76.5 680 L 90 764 L 180 764 Z" fill="#8B4D30" stroke="#8B4D30" strokeWidth="0.6" />
                    <ellipse cx="180" cy="104" rx="75" ry="84" fill={SKIN} />
                    <ellipse cx="102" cy="140" rx="12" ry="15" fill={SKIN} />
                    <ellipse cx="258" cy="140" rx="12" ry="15" fill={SKIN} />
                    {/* The inner svg crops the hair, so ear length stops at the ears. */}
                    <svg x="0" y="0" width={FIGURE_WIDTH} height={active.name === "Ear" ? active.y : FIGURE_HEIGHT}>
                        <path d="M180 10 C234 10 259.5 46 267 96 C273 136 273 176 258 192 L102 192 C87 176 87 136 93 96 C100.5 46 126 10 180 10 Z" fill="#24120B" />
                        {BRAIDS.map(([crown, tip], index) => (
                            <g key={tip} strokeLinecap="round">
                                <line x1={crown} y1="124" x2={tip} y2={braidEnd} stroke={index % 2 ? "#321A10" : "#24120B"} strokeWidth="15.5" />
                                <line x1={crown} y1="124" x2={tip} y2={braidEnd} stroke={PLAIT} strokeWidth="6" strokeDasharray="2 8" strokeLinecap="butt" />
                            </g>
                        ))}
                        <path d="M112.5 58 C138 26 222 26 247.5 58 M99 92 C132 60 228 60 261 92 M96 126 C132 96 228 96 264 126" fill="none" stroke={PLAIT} strokeWidth="2" />
                    </svg>
                </svg>
                <svg width={labelLeft} height={height} className="pointer-events-none absolute left-0 top-0" aria-hidden="true">
                    {GUIDE_LENGTHS.map((length, index) => {
                        const selected = length.name === active.name;
                        return (
                            <polyline
                                key={length.name}
                                points={`${274 * scale},${length.y * scale} ${350 * scale},${length.y * scale} ${labelLeft},${labelCentres[index]}`}
                                fill="none"
                                stroke={selected ? "#2C1810" : "#8A6A57"}
                                strokeWidth={selected ? 2 : 1}
                                strokeDasharray={selected ? undefined : "3 3"}
                            />
                        );
                    })}
                </svg>
                {GUIDE_LENGTHS.map((length, index) => {
                    const selected = length.name === active.name;
                    return (
                        <button
                            key={length.name}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setActive(length)}
                            className={`absolute flex items-center whitespace-nowrap rounded-full px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A05B3A] ${selected ? "bg-[#2C1810] font-semibold text-white" : "text-[#2C1810] hover:bg-[#E8D5C6]"}`}
                            style={{ left: labelLeft, top: labelCentres[index] - LABEL_GAP / 2, height: LABEL_GAP }}
                        >
                            {length.name}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
