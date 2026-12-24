import { describe, expect, it } from "vitest";
import { FIGURE_HEIGHT, findGuideLength, GUIDE_LENGTHS, spreadLabels } from "./length-guide";

describe("length guide", () => {
    it.each([["Arm pit", "Arm Pit"], ["Armpit", "Arm Pit"], ["Bra Strap", "Bra-Strap"], ["Mid-back", "Mid-Back"], ["shoulder", "Shoulder"], ["Waist Length", "Waist"]])("matches %s", (name, expected) => {
        expect(findGuideLength(name)?.name).toBe(expected);
    });

    it("ignores options that are not lengths", () => {
        expect(findGuideLength("small parts")).toBeUndefined();
        expect(findGuideLength(null)).toBeUndefined();
    });

    it.each([340, 460, 640])("keeps labels apart and inside a %ipx figure", height => {
        const labels = spreadLabels(GUIDE_LENGTHS.map(length => length.y * height / FIGURE_HEIGHT), 28, height);
        labels.forEach((label, i) => {
            expect(label).toBeGreaterThanOrEqual(14 - 0.001);
            expect(label).toBeLessThanOrEqual(height - 14 + 0.001);
            if (i > 0) expect(label - labels[i - 1]).toBeGreaterThanOrEqual(28 - 0.001);
        });
    });
});
