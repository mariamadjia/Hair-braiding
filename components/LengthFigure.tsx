"use client";

import { useEffect, useRef, useState } from "react";
import HairFigure from "@/components/HairFigure";
import { FIGURE_HEIGHT, FIGURE_WIDTH, findGuideLength, GUIDE_LENGTHS, spreadLabels } from "@/lib/length-guide";

const MIN_HEIGHT = 340;
const LABEL_GAP = 28;
const LEADER_WIDTH = 28;
const LABEL_WIDTH = 112;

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

    return (
        <div ref={frameRef} className="flex max-h-[640px] min-h-[340px] w-full flex-1 items-center justify-center">
            <div role="group" aria-label="Hair lengths" className="relative shrink-0" style={{ height, width: labelLeft + LABEL_WIDTH }}>
                <svg viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`} width={FIGURE_WIDTH * scale} height={height} className="absolute left-0 top-0" aria-hidden="true">
                    <HairFigure length={active} />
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
