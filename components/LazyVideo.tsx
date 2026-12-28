"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
} from "react";

interface LazyVideoProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  playsInline?: boolean;
  delayMs?: number;
  ariaLabel?: string;
  poster?: string;
  eager?: boolean;
}

export default function LazyVideo({
  children,
  className,
  style,
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  delayMs = 0,
  ariaLabel = "Decorative salon video",
  poster,
  eager = false,
}: LazyVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // The server-rendered tag has no muted attribute, and Safari refuses to
    // start a video on its own unless it is already marked as muted.
    video.muted = muted;

    if (eager) {
      video.preload = "auto";
      video.load();
      hasLoadedRef.current = true;
      const startPlayback = () => {
        if (autoPlay) void video.play().catch(() => {});
      };
      startPlayback();
      video.addEventListener("canplay", startPlayback);
      window.addEventListener("pageshow", startPlayback);
      return () => {
        video.removeEventListener("canplay", startPlayback);
        window.removeEventListener("pageshow", startPlayback);
        video.pause();
      };
    }

    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let nearScreen = false;
    const startPlayback = () => {
      if (!autoPlay || !nearScreen) return;
      void video.play().catch(() => {
        // Autoplay can be blocked by browser or battery-saving settings.
      });
    };
    // Safari rejects play() until the video has data, so ask again once it does.
    video.addEventListener("canplay", startPlayback);

    const observer = new IntersectionObserver(
      ([entry]) => {
        nearScreen = entry.isIntersecting;
        if (nearScreen) {
          loadTimer = setTimeout(() => {
            if (!hasLoadedRef.current) {
              video.preload = "metadata";
              video.autoplay = autoPlay;
              video.load();
              hasLoadedRef.current = true;
            }
            startPlayback();
          }, delayMs);
        } else {
          if (loadTimer) clearTimeout(loadTimer);
          video.pause();
        }
      },
      // Start early enough for the first frame to be ready when the user
      // reaches a footer, while still avoiding video work near page load.
      { rootMargin: "800px 0px", threshold: 0.01 },
    );

    // Let the first screen finish before any video starts downloading.
    const watch = () => observer.observe(video);
    if (document.readyState === "complete") watch();
    else window.addEventListener("load", watch, { once: true });

    return () => {
      window.removeEventListener("load", watch);
      if (loadTimer) clearTimeout(loadTimer);
      observer.disconnect();
      video.removeEventListener("canplay", startPlayback);
      video.pause();
    };
  }, [autoPlay, delayMs, eager, muted]);

  return (
    <video
      ref={videoRef}
      className={className}
      style={style}
      preload={eager ? "auto" : "none"}
      // The autoplay attribute makes browsers download at once, even with preload="none".
      // Lazy videos get it from the observer above, once they are near the screen.
      autoPlay={eager && autoPlay}
      loop={loop}
      muted={muted}
      playsInline={playsInline}
      aria-label={ariaLabel}
      poster={poster}
    >
      {children}
    </video>
  );
}
