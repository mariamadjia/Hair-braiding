import { useSyncExternalStore } from "react";

/** Matches Tailwind's "sm" and the 40rem step in admin.css. */
const PHONE = "(max-width: 39.99rem)";

/** True on phone-sized screens. */
export const usePhone = () => useSyncExternalStore(
  onChange => { const query = window.matchMedia(PHONE); query.addEventListener("change", onChange); return () => query.removeEventListener("change", onChange); },
  () => window.matchMedia(PHONE).matches,
  () => false,
);
