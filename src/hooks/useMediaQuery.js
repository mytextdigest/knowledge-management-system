"use client";

import { useCallback, useSyncExternalStore } from "react";

// Whether a CSS media query matches; `onServer` is the answer before hydration.
export function useMediaQuery(query, onServer = false) {
  const subscribe = useCallback((onChange) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => onServer);
}
