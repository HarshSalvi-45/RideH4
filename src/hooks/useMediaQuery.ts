"use client";

import { useSyncExternalStore } from "react";

/**
 * Returns true while the media query matches, e.g. useMediaQuery("(min-width: 1024px)").
 * Returns false during server rendering.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Breakpoints from the design system. */
export const MEDIA = {
  tablet: "(min-width: 600px)",
  desktop: "(min-width: 1024px)",
} as const;
