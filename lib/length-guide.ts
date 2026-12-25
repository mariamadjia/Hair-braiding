/** Drawing size of the length guide figure, in SVG units. */
export const FIGURE_WIDTH = 360;
export const FIGURE_HEIGHT = 764;

/** Every length in the guide and where it falls on the figure, in SVG units from the top. */
export const GUIDE_LENGTHS = [
    { name: "Ear", y: 134.8 },
    { name: "Neck", y: 196.6 },
    { name: "Collarbone", y: 221.8 },
    { name: "Shoulder", y: 248.8 },
    { name: "Arm Pit", y: 345 }, // Where the arm meets the top in HairFigure.
    { name: "Bra-Strap", y: 380.8 },
    { name: "Mid-Back", y: 416.2 },
    { name: "Waist", y: 452.8 },
    { name: "Hip", y: 504.4 },
    { name: "Tailbone", y: 549.4 },
    { name: "Classic", y: 611.8 },
    { name: "Mid-Thigh", y: 727.6 },
] as const;

const lengthKey = (name: string) => name.toLowerCase().replace(/length/g, "").replace(/[^a-z]/g, "");

/** Matches the catalog's spellings ("Arm pit", "Armpit", "Bra Strap") to a guide length. */
export function findGuideLength(name?: string | null) {
    if (!name) return undefined;
    const key = lengthKey(name);
    return GUIDE_LENGTHS.find(length => lengthKey(length.name) === key);
}

/**
 * Spreads label centres at least `gap` apart inside 0..height, keeping each as
 * close as it can be to the spot it points at.
 */
export function spreadLabels(targets: number[], gap: number, height: number): number[] {
    const centres = [...targets];
    for (let i = 0; i < centres.length; i++) {
        centres[i] = Math.max(centres[i], i === 0 ? gap / 2 : centres[i - 1] + gap);
    }
    for (let i = centres.length - 1; i >= 0; i--) {
        centres[i] = Math.min(centres[i], i === centres.length - 1 ? height - gap / 2 : centres[i + 1] - gap);
    }
    return centres;
}
