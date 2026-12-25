"use client";

import { useCallback, useSyncExternalStore } from "react";

// Table or cards in the Knowledge Repository, remembered per browser.
const KEY = "kms:repository:view";
const CHANGED = "kms:repository-view";
let fallback = "table"; // when storage is blocked

function stored() {
  try { return localStorage.getItem(KEY) === "cards" ? "cards" : "table"; } catch { return fallback; }
}
function subscribe(onChange) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function useRepositoryView() {
  const view = useSyncExternalStore(subscribe, stored, () => "table");
  const setView = useCallback((value) => {
    fallback = value;
    try { localStorage.setItem(KEY, value); } catch {}
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [view, setView];
}
