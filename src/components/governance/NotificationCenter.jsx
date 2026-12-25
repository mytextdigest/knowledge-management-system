"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import SidebarItem from "@/components/layout/SidebarItem";

export default function NotificationCenter({ orgId, collapsed = false, active = false }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const rootRef = useRef(null);

  // The list opens over the page, so a click elsewhere or Escape closes it.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const refresh = useCallback(async (signal) => {
    if (!orgId) return;
    try {
      const res = await fetch(`/api/org/${encodeURIComponent(orgId)}/notifications?limit=30`, { signal, cache: "no-store" });
      if (!res.ok) throw new Error("Notifications unavailable");
      const data = await res.json();
      if (signal?.aborted) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setUnreadCount(Number(data.unreadCount) || 0);
      setError("");
    } catch (err) {
      if (!signal?.aborted) setError(err.message || "Unable to load notifications");
    }
  }, [orgId]);

  useEffect(() => {
    const controller = new AbortController();
    setItems([]);
    setUnreadCount(0);
    setError("");
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function markRead(id) {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/org/${encodeURIComponent(orgId)}/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
      if (!res.ok) throw new Error("Unable to mark notification as read");
      await refresh();
    } catch (err) { setError(err.message || "Unable to update notification"); }
    finally { setBusyId(null); }
  }

  if (!orgId) return null;
  return (
    <section ref={rootRef} className="relative" aria-label="Notifications">
      <SidebarItem icon={Bell} label="Notifications" badge={unreadCount} collapsed={collapsed} active={active}
        aria-expanded={open} onClick={() => { setOpen(v => !v); void refresh(); }} />
      {open && <div className="absolute left-0 right-3.5 top-full z-50 mt-1 max-h-[60vh] overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 text-sm text-gray-900 shadow-large lg:left-full lg:right-auto lg:top-0 lg:ml-2 lg:mt-0 lg:w-80 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
        {error && <p role="alert" className="mb-2 text-red-700 dark:text-red-300">{error}</p>}
        <a className="mb-2 block px-2 text-xs font-medium text-primary-600 hover:underline dark:text-primary-300" href={`/org/${encodeURIComponent(orgId)}/notifications`}>View all & preferences</a>
        {!items.length && !error && <p className="p-2 text-gray-500 dark:text-gray-400">No notifications</p>}
        {items.map(item => (
          <div key={item.id} className="border-b border-gray-200 p-2 dark:border-gray-700 last:border-b-0">
            <p className={item.readAt ? "text-gray-500 dark:text-gray-400" : "font-semibold"}>{item.title}</p>
            {item.body && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{item.body}</p>}
            <div className="mt-2 flex gap-3 text-xs">
              {typeof item.link === "string" && item.link.startsWith("/") && !item.link.startsWith("//") &&
                <a className="font-medium text-primary-600 hover:underline dark:text-primary-300" href={item.link}>Open</a>}
              {!item.readAt && <button type="button" disabled={busyId === item.id} onClick={() => markRead(item.id)} className="font-medium text-primary-600 hover:underline disabled:opacity-50 dark:text-primary-300">Mark read</button>}
            </div>
          </div>
        ))}
      </div>}
    </section>
  );
}
