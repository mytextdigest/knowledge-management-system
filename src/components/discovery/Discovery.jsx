"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, Bookmark, BookmarkPlus, ChevronDown, ListChecks } from "lucide-react";
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalContent,
  ModalFooter,
} from "@/components/ui/Modal";
import Popover, { menuItemClass } from "@/components/ui/Popover";
import { useToast } from "@/components/ui/Toast";

const cls =
  "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800";
const card =
  "rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800";
const errorClass =
  "rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300";

async function api(org, path, method = "GET", body) {
  const response = await fetch(`/api/org/${org}/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Request failed"), {
      status: response.status,
    });
  return data;
}

const WatchContext = createContext(null);

export function WatchProvider({ orgId, children }) {
  const [rows, setRows] = useState([]);
  const [loadedOrg, setLoadedOrg] = useState(null);
  const [pending, setPending] = useState({});
  const locks = useRef(new Set());
  const toast = useToast();
  useEffect(() => {
    if (!orgId) return;
    let live = true;
    api(orgId, "watches")
      .then((data) => {
        if (live) {
          setRows(data);
          setLoadedOrg(orgId);
        }
      })
      .catch((error) => {
        if (live) toast.error(error.message);
      });
    return () => {
      live = false;
    };
  }, [orgId, toast.error]);
  async function toggle(targetType, targetId) {
    const key = `${targetType}:${targetId}`;
    if (locks.current.has(key) || loadedOrg !== orgId) return;
    locks.current.add(key);
    setPending((prev) => ({ ...prev, [key]: true }));
    try {
      const watch = rows.find(
        (w) => w.targetType === targetType && w.targetId === targetId,
      );
      if (watch) {
        await api(
          orgId,
          `watches?id=${encodeURIComponent(watch.id)}`,
          "DELETE",
        );
        setRows((prev) => prev.filter((w) => w.id !== watch.id));
      } else {
        const created = await api(orgId, "watches", "POST", {
          targetType,
          targetId,
        });
        setRows((prev) => [
          ...prev.filter((w) => w.id !== created.id),
          created,
        ]);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      locks.current.delete(key);
      setPending((prev) => ({ ...prev, [key]: false }));
    }
  }
  return (
    <WatchContext.Provider
      value={{ rows, ready: loadedOrg === orgId, pending, toggle }}
    >
      {children}
    </WatchContext.Provider>
  );
}

function FollowControl({ targetType, targetId, label, compact, iconOnly, className }) {
  const { rows, ready, pending, toggle } = useContext(WatchContext);
  const following = rows.some(
    (w) => w.targetType === targetType && w.targetId === targetId,
  );
  const Icon = following ? BellRing : Bell;
  const text = `${following ? "Following" : "Follow"}${label ? ` ${label}` : ""}`;
  return (
    <button
      type="button"
      aria-pressed={following}
      disabled={!ready || pending[`${targetType}:${targetId}`]}
      onClick={() => toggle(targetType, targetId)}
      title={text}
      aria-label={iconOnly ? text : undefined}
      className={className || `inline-flex min-w-0 max-w-[16rem] shrink-0 items-center gap-1.5 rounded-md border border-gray-300 bg-white font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700 ${compact ? "px-2.5 py-1.5 text-xs" : "h-8 px-2 text-xs"}`}
    >
      <Icon className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} shrink-0`} />
      {iconOnly ? null : <span className="truncate">{text}</span>}
    </button>
  );
}

export function Follow(props) {
  const shared = useContext(WatchContext);
  return shared ? (
    <FollowControl {...props} />
  ) : (
    <WatchProvider key={props.orgId} orgId={props.orgId}>
      <FollowControl {...props} />
    </WatchProvider>
  );
}

export function useRun(orgId) {
  return async (id) => {
    const data = await api(
      orgId,
      `saved-searches?run=${encodeURIComponent(id)}`,
    );
    if (data.notes.length)
      sessionStorage.setItem(
        `kms.discovery.notes.${orgId}`,
        data.notes.join(" "),
      );
    window.location.assign(data.url);
  };
}

export function SavedMenu({ orgId, filters, facets, orgRole, className = cls }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [notify, setNotify] = useState(true);
  const [open, setOpen] = useState(false);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = useRun(orgId);
  const toast = useToast();
  useEffect(() => {
    const key = `kms.discovery.notes.${orgId}`;
    const notes = sessionStorage.getItem(key);
    if (notes) {
      sessionStorage.removeItem(key);
      toast.warning(notes);
    }
  }, [orgId, toast.warning]);
  useEffect(() => {
    let live = true;
    api(orgId, "saved-searches")
      .then((data) => {
        if (live) setRows(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [orgId]);
  async function save() {
    setBusy(true);
    setError("");
    const { search, ...rest } = filters;
    try {
      await api(orgId, "saved-searches", "POST", {
        name,
        query: search || "",
        filters: { ...rest, facets },
        notify: notify,
        replace,
      });
      setRows(await api(orgId, "saved-searches"));
      setOpen(false);
      setName("");
      setReplace(false);
      toast.success("Search saved");
    } catch (e) {
      if (e.status === 409 && !replace) setReplace(true);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover
        role="menu"
        align="end"
        label="Saved searches"
        className={className}
        panelClassName="min-w-60 py-1"
        trigger={
          <>
            <Bookmark className="h-4 w-4" aria-hidden /> Saved{" "}
            <ChevronDown className="h-3.5 w-3.5 text-gray-500" aria-hidden />
          </>
        }
      >
        {(close) => (
          <>
            <button
              type="button"
              className={menuItemClass}
              onClick={() => {
                close();
                setOpen(true);
                setReplace(false);
                setError("");
              }}
            >
              <BookmarkPlus className="h-4 w-4 text-gray-500" aria-hidden /> Save
              this search
            </button>
            <div className="my-1 max-h-64 overflow-y-auto border-y border-gray-100 py-1 dark:border-gray-700">
              {rows.length ? (
                rows.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={menuItemClass}
                    title={`Run ${s.name}`}
                    onClick={() => {
                      close();
                      run(s.id).catch((x) => setError(x.message));
                    }}
                  >
                    <span className="max-w-64 truncate">{s.name}</span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
                  No saved searches yet.
                </p>
              )}
            </div>
            <Link className={menuItemClass} href={`/org/${orgId}/discovery`}>
              <ListChecks className="h-4 w-4 text-gray-500" aria-hidden />{" "}
              Following &amp; saved searches
            </Link>
          </>
        )}
      </Popover>
      {!open && error && (
        <div role="alert" className={errorClass}>
          {error}
        </div>
      )}
      <Modal
        isOpen={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
      >
        <ModalHeader>
          <ModalTitle>
            {replace ? "Replace saved search?" : "Save search"}
          </ModalTitle>
        </ModalHeader>
        <ModalContent>
          {replace ? (
            <p>
              A search with this name exists. Replace its query and filters?
            </p>
          ) : (
            <div className="space-y-3">
              <input
                className={`${cls} w-full`}
                aria-label="Search name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={notify}
                  disabled={!orgRole}
                  onChange={(e) => setNotify(e.target.checked)}
                />{" "}
                Notify me about new results
              </label>
            </div>
          )}
          {error && (
            <div role="alert" className={errorClass}>
              {error}
            </div>
          )}
        </ModalContent>
        <ModalFooter>
          <button
            className={cls}
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            Cancel
          </button>
          <button
            className={cls}
            disabled={busy || !name.trim()}
            onClick={save}
          >
            {replace ? "Replace" : "Save"}
          </button>
        </ModalFooter>
      </Modal>
    </div>
  );
}

export function DiscoveryLists({ orgId }) {
  const [rows, setRows] = useState([]);
  const [watches, setWatches] = useState([]);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = useRun(orgId);
  async function load() {
    const [s, w] = await Promise.all([
      api(orgId, "saved-searches"),
      api(orgId, "watches"),
    ]);
    setRows(s);
    setWatches(w);
  }
  useEffect(() => {
    let live = true;
    Promise.all([api(orgId, "saved-searches"), api(orgId, "watches")])
      .then(([s, w]) => {
        if (live) {
          setRows(s);
          setWatches(w);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [orgId]);
  async function action(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      setDialog(null);
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="space-y-6 text-gray-900 dark:text-gray-100">
      <header>
        <h1 className="text-2xl font-bold">Personal Discovery</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Manage saved searches and follow knowledge that matters to you.
        </p>
      </header>
      {error && (
        <div role="alert" className={errorClass}>
          {error}
        </div>
      )}
      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-semibold">Saved searches</h2>
        {!rows.length && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No saved searches.
          </p>
        )}
        {rows.map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700"
          >
            <a
              href={`/org/${orgId}/repository`}
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
              onClick={(e) => {
                e.preventDefault();
                run(s.id).catch((x) => toast.error(x.message));
              }}
            >
              {s.name}
            </a>
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {s.query}
            </span>
            <button
              className={cls}
              disabled={busy}
              onClick={() => {
                setName(s.name);
                setDialog({ type: "rename", id: s.id });
              }}
            >
              Rename
            </button>
            <label
              className="flex gap-1 text-sm"
              title="Get a notification when new documents match this search"
            >
              <input
                type="checkbox"
                disabled={busy}
                checked={s.notify}
                onChange={(e) =>
                  action(() =>
                    api(orgId, "saved-searches", "PATCH", {
                      id: s.id,
                      notify: e.target.checked,
                    }),
                  )
                }
              />{" "}
              Notify
            </label>
            <button
              className={cls}
              disabled={busy}
              title="Show this search in your Following list"
              onClick={() =>
                action(async () => {
                  const w = watches.find(
                    (w) =>
                      w.targetType === "saved_search" && w.targetId === s.id,
                  );
                  if (w)
                    await api(
                      orgId,
                      `watches?id=${encodeURIComponent(w.id)}`,
                      "DELETE",
                    );
                  else
                    await api(orgId, "watches", "POST", {
                      targetType: "saved_search",
                      targetId: s.id,
                    });
                })
              }
            >
              {watches.some(
                (w) => w.targetType === "saved_search" && w.targetId === s.id,
              )
                ? "Following"
                : "Follow"}
            </button>
            <button
              className={cls}
              disabled={busy}
              onClick={() => setDialog({ type: "delete", id: s.id })}
            >
              Delete
            </button>
          </div>
        ))}
      </section>
      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-semibold">Following</h2>
        {!watches.length && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Nothing followed yet.
          </p>
        )}
        {watches.map((w) => (
          <div
            key={w.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700"
          >
            {w.href ? (
              <Link
                className="text-blue-600 hover:underline dark:text-blue-400"
                href={w.href}
              >
                {w.label}
              </Link>
            ) : (
              <span>{w.label}</span>
            )}
            <button
              className={cls}
              disabled={busy}
              onClick={() =>
                action(() =>
                  api(
                    orgId,
                    `watches?id=${encodeURIComponent(w.id)}`,
                    "DELETE",
                  ),
                )
              }
            >
              Unfollow
            </button>
          </div>
        ))}
      </section>
      <Modal
        isOpen={!!dialog}
        onClose={() => {
          if (!busy) setDialog(null);
        }}
      >
        <ModalHeader>
          <ModalTitle>
            {dialog?.type === "rename"
              ? "Rename saved search"
              : "Delete saved search?"}
          </ModalTitle>
        </ModalHeader>
        <ModalContent>
          {dialog?.type === "rename" ? (
            <input
              className={`${cls} w-full`}
              aria-label="New search name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          ) : (
            <p>This removes the saved search and its follow entry.</p>
          )}
        </ModalContent>
        <ModalFooter>
          <button
            className={cls}
            disabled={busy}
            onClick={() => setDialog(null)}
          >
            Cancel
          </button>
          <button
            className={cls}
            disabled={busy || (dialog?.type === "rename" && !name.trim())}
            onClick={() =>
              action(() =>
                dialog.type === "rename"
                  ? api(orgId, "saved-searches", "PATCH", {
                      id: dialog.id,
                      name,
                    })
                  : api(
                      orgId,
                      `saved-searches?id=${encodeURIComponent(dialog.id)}`,
                      "DELETE",
                    ),
              )
            }
          >
            {dialog?.type === "rename" ? "Rename" : "Delete"}
          </button>
        </ModalFooter>
      </Modal>
    </main>
  );
}
