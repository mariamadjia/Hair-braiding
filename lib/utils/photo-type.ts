/** What a photo really is, read from its first bytes instead of the name or type the sender gave it. */
export function detectPhotoType(bytes: Uint8Array): { contentType: string; extension: string } | null {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { contentType: "image/jpeg", extension: ".jpg" };
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return { contentType: "image/png", extension: ".png" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { contentType: "image/webp", extension: ".webp" };
  return null;
}
