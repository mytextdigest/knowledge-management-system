"use client";

import { useCallback, useSyncExternalStore } from "react";

// Whether the desktop sidebar is collapsed to icons, remembered per browser.
// Every page mounts its own Layout, so the value is read straight from storage
// (not in an effect): moving between pages never flashes the full sidebar.
// Below lg the sidebar is a drawer and always shows in full.
const KEY = "kms:sidebar:collapsed";
const CHANGED = "kms:sidebar-collapsed";
const DESKTOP = "(min-width: 1024px)";
let fallback = false; // when storage is blocked

function stored() {
  try { return localStorage.getItem(KEY) === "1"; } catch { return fallback; }
}
function subscribe(onChange) {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    mq.removeEventListener("change", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}
const isDesktop = () => window.matchMedia(DESKTOP).matches;
const snapshot = () => stored() && isDesktop();
const serverSnapshot = () => false;

// forced: collapse for now (a page that needs the room), without changing the saved choice.
export function useSidebarCollapsed(forced = false) {
  const saved = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const desktop = useSyncExternalStore(subscribe, isDesktop, serverSnapshot);
  const collapsed = forced ? desktop : saved;
  const setCollapsed = useCallback((value) => {
    fallback = value;
    try { localStorage.setItem(KEY, value ? "1" : "0"); } catch {}
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [collapsed, setCollapsed];
}
