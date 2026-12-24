import type { CSSProperties } from "react";
import Image from "next/image";
import { canOptimizeImage } from "@/lib/utils/image";

interface SmartImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  className?: string;
  style?: CSSProperties;
  preload?: boolean;
}

/** Sends a photo at the size the screen needs, or as it is when next/image can't handle its address. */
export default function SmartImage({ preload = false, ...image }: SmartImageProps) {
  if (canOptimizeImage(image.src)) return <Image {...image} preload={preload} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...image} loading={preload ? "eager" : "lazy"} decoding="async" />;
}
