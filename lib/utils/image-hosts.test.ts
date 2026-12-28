import { describe, expect, it } from "vitest";
import { canOptimizeImage } from "./image";
import { detectPhotoType } from "./photo-type";

describe("photo safety", () => {
  it("resizes only our own photos", () => {
    const backend = "https://backend-hairbraiding.onrender.com";
    expect(canOptimizeImage(`${backend}/api/gallery/image/a.jpg`)).toBe(true);
    expect(canOptimizeImage("/backend-api/api/gallery/image/a.jpg")).toBe(true);
    expect(canOptimizeImage(`${backend}/api/booking`)).toBe(false);
    expect(canOptimizeImage("https://example.com/Gallery/a.jpg")).toBe(false);
    expect(canOptimizeImage("https://")).toBe(false);
  });

  it("recognizes photos by their contents", () => {
    const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
    expect(detectPhotoType(bytes("\x89PNG\r\n\x1a\n...."))?.extension).toBe(".png");
    expect(detectPhotoType(bytes("RIFF....WEBPVP8 "))?.extension).toBe(".webp");
    expect(detectPhotoType(bytes("<svg onload=x>"))).toBeNull();
    expect(detectPhotoType(new Uint8Array())).toBeNull();
  });
});
