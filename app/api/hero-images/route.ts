import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { MAX_HERO_IMAGES, readHeroImages } from "@/lib/hero-images";

export async function GET() {
  try {
    let backendAvailable = false;

    try {
      const images = await readHeroImages();
      backendAvailable = true;

      if (images.length > 0) {
        return NextResponse.json({
          images,
          source: "backend",
        }, { headers: { "Cache-Control": "no-store" } });
      }
    } catch (error) {
      console.error("Hero backend request failed:", error);
    }

    // Local fallback images only when the backend is unavailable
    // or there are no Hero images in the backend.
    const heroDirectory = path.join(process.cwd(), "public", "hero");

    if (fs.existsSync(heroDirectory)) {
      const imageFiles = fs
        .readdirSync(heroDirectory)
        .filter((file) => /\.(jpg|jpeg|png|gif|webp)$/i.test(file))
        .slice(0, MAX_HERO_IMAGES);

      if (imageFiles.length > 0) {
        return NextResponse.json({
            images: imageFiles.map((file) => ({ imageUrl: `/hero/${file}`, focalPosition: "center" })),
          source: backendAvailable
            ? "filesystem-fallback"
            : "filesystem",
        });
      }
    }

    return NextResponse.json({
      images: [],
      source: "none",
    });
  } catch (error) {
    console.error("Error loading hero images:", error);

    return NextResponse.json({
      images: [],
      source: "error",
    });
  }
}
