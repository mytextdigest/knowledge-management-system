"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const GAP = 6;
const EDGE = 8;

/**
 * A button that opens a floating panel. The panel is rendered in <body>, so
 * tables and cards that clip their content don't cut it off, and it flips
 * above the button when there is no room below.
 *
 * trigger: what the button shows (node, or (open) => node)
 * children: the panel's content, (close) => node
 */
export default function Popover({
  trigger, children, label, title = label, role = "dialog", align = "end", className, panelClassName, disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);

  const close = useCallback(() => { setOpen(false); setPosition(null); }, []);

  const place = useCallback(() => {
    const button = buttonRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!button || !panel) return;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const below = button.bottom + GAP;
    const above = button.top - GAP - height;
    const top = below + height > window.innerHeight - EDGE && above >= EDGE ? above : below;
    const left = align === "end" ? button.right - width : button.left;
    setPosition({
      top,
      left: Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE)),
      maxHeight: Math.max(160, window.innerHeight - top - EDGE),
    });
  }, [align]);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector("button:not([disabled]), a[href], input, select")?.focus({ preventScroll: true });
    const onPointer = (e) => {
      if (!panelRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation(); // not the dialog or preview underneath
        close();
        buttonRef.current?.focus();
      } else if (role === "menu" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const items = [...panelRef.current.querySelectorAll("button:not([disabled]), a[href]")];
        if (!items.length) return;
        e.preventDefault();
        const at = items.indexOf(document.activeElement);
        items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    const onScroll = (e) => { if (!panelRef.current?.contains(e.target)) place(); };
    const resized = new ResizeObserver(place);
    if (panelRef.current) resized.observe(panelRef.current);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      resized.disconnect();
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open, close, place, role]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-haspopup={role}
        aria-label={label}
        title={title}
        className={className}
      >
        {typeof trigger === "function" ? trigger(open) : trigger}
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              role={role}
              aria-label={label}
              style={position || { top: 0, left: 0, visibility: "hidden" }}
              className={cn(
                "fixed z-[60] max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-gray-200 bg-white text-gray-900 shadow-large dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100",
                panelClassName,
              )}
            >
              {children(close)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export const menuItemClass =
  "flex w-full items-center gap-2.5 whitespace-nowrap px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 focus-visible:bg-gray-100 focus-visible:outline-none disabled:opacity-50 dark:text-gray-200 dark:hover:bg-gray-700 dark:focus-visible:bg-gray-700";
