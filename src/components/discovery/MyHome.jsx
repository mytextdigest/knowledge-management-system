"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Bookmark, Clock, Inbox, Rss, Sparkles } from "lucide-react";

const link = "text-primary-600 hover:underline";
const card =
  "rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800";

// Fetch independently so a failed card does not hide the rest of the feed.
function useResource(orgId, endpoint, enabled = true) {
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setState({ data: null, error: "" });
    fetch(`/api/org/${orgId}/${endpoint}`)
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          const error = Error("Unable to load this section.");
          error.code = body.error;
          throw error;
        }
        return r.json();
      })
      .then((data) => {
        if (active) setState({ data, error: "" });
      })
      .catch((error) => {
        if (active)
          setState({ data: null, error: error.message, code: error.code });
      });
    return () => {
      active = false;
    };
  }, [orgId, endpoint, enabled]);
  return [state, setState];
}

// Keep loading and errors local to each card.
function Status({ state, children }) {
  if (state.error)
    return (
      <p
        role="alert"
        className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        {state.error}
      </p>
    );
  if (!state.data)
    return (
      <div aria-label="Loading" className="animate-pulse space-y-2">
        <div className="h-3 w-3/4 rounded bg-gray-200 dark:bg-gray-700" />
        <div className="h-3 w-1/2 rounded bg-gray-200 dark:bg-gray-700" />
      </div>
    );
  return children;
}

// Render the same card treatment for each personalized section.
function Card({ title, icon: Icon, state, children }) {
  return (
    <section className={card}>
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-900 dark:text-gray-100">
        <Icon className="h-4 w-4" />
        {title}
      </h2>
      <Status state={state}>{children}</Status>
    </section>
  );
}

// Use a lightweight count-only request on the landing page.
export function MyHomeSummary({ orgId, preview }) {
  const [state] = useResource(orgId, "my-home?summary=1", !preview);
  if (preview)
    return (
      <p className="text-sm text-gray-500">
        Personalized counts appear on the live page.
      </p>
    );
  return (
    <Status state={state}>
      {state.data &&
        (state.data.updates || state.data.newMatches ? (
          <div className="grid grid-cols-2 gap-4">
            {[
              [state.data.updates, "Updates"],
              [state.data.newMatches, "New in saved searches"],
            ].map(([count, label]) => (
              <div key={label}>
                <p className="text-2xl font-semibold">{count}</p>
                <p className="text-sm text-gray-500">{label}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500">You&apos;re all caught up.</p>
        ))}
    </Status>
  );
}

// Express notification age in readable relative units.
function relativeTime(value) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60000),
  );
  if (minutes < 1) return "Just now";
  const [n, unit] =
    minutes < 60
      ? [minutes, "minute"]
      : minutes < 1440
        ? [Math.floor(minutes / 60), "hour"]
        : [Math.floor(minutes / 1440), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

// Show actionable personalized activity without exposing raw notification types.
export default function MyHome({ orgId }) {
  const router = useRouter();
  const [feed, setFeed] = useResource(orgId, "my-home");
  const [tasks] = useResource(orgId, "task-counts");
  const [rec] = useResource(orgId, "recommendations");
  const [following, setFollowing] = useResource(orgId, "watches");
  const [searchError, setSearchError] = useState("");
  const [followError, setFollowError] = useState("");
  const empty = (message) => <p className="text-sm text-gray-500">{message}</p>;
  const alertBox =
    "rounded bg-amber-50 p-2 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
  // Opening an update marks it read, like the notification center does.
  const markRead = (n) => {
    if (n.readAt) return;
    setFeed((old) => ({
      ...old,
      data: {
        ...old.data,
        updates: old.data.updates.map((x) =>
          x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x,
        ),
      },
    }));
    fetch(
      `/api/org/${orgId}/notifications/${encodeURIComponent(n.id)}/read`,
      { method: "PATCH", keepalive: true },
    ).catch(() => {});
  };
  return (
    <main className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold">My Feed</h1>
        <p className="text-sm text-gray-500">
          Your followed knowledge, saved searches and personalized updates.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Updates from what you follow" icon={Bell} state={feed}>
          {feed.data?.updates.length
            ? feed.data.updates.map((n) => (
                <div
                  key={n.id}
                  className="mb-3 border-b border-gray-200 pb-3 last:border-0 dark:border-gray-700"
                >
                  <div className="flex items-center gap-2">
                    {!n.readAt && (
                      <span
                        aria-label="Unread"
                        className="h-2 w-2 rounded-full bg-primary-600"
                      />
                    )}
                    {n.link?.startsWith("/") && !n.link.startsWith("//") ? (
                      <Link
                        className={`${link} font-semibold`}
                        href={n.link}
                        onClick={() => markRead(n)}
                      >
                        {n.title}
                      </Link>
                    ) : (
                      <strong>{n.title}</strong>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {n.body}
                  </p>
                  <p className="text-xs text-gray-500">
                    {relativeTime(n.createdAt)}
                  </p>
                </div>
              ))
            : empty("Nothing new from what you follow.")}
        </Card>
        <Card title="Saved searches — new results" icon={Bookmark} state={feed}>
          {searchError && (
            <p role="alert" className={alertBox}>
              {searchError}
            </p>
          )}
          {feed.data?.saved.length
            ? feed.data.saved.map((s) => (
                <button
                  key={s.id}
                  className={`flex w-full items-center justify-between py-2 ${link}`}
                  onClick={async () => {
                    try {
                      const r = await fetch(
                        `/api/org/${orgId}/saved-searches?run=${encodeURIComponent(s.id)}`,
                      );
                      if (!r.ok) throw Error("Search unavailable");
                      router.push((await r.json()).url);
                    } catch (e) {
                      setSearchError(e.message);
                    }
                  }}
                >
                  <span>{s.name}</span>
                  {s.newCount > 0 && (
                    <span className="rounded-full bg-primary-50 px-2 text-xs text-primary-700">
                      {s.newCount} new
                    </span>
                  )}
                </button>
              ))
            : empty("No saved searches yet. Save one from the Repository.")}
        </Card>
        <Card
          title="Recommended for you"
          icon={Sparkles}
          state={
            rec.code === "ORG_OPENAI_KEY_MISSING"
              ? { data: { recommendations: [] }, error: "" }
              : rec
          }
        >
          {rec.data?.recommendations?.length
            ? rec.data.recommendations.map((d) => (
                <Link
                  className={`block ${link}`}
                  key={d.documentId}
                  href={`/document?id=${d.documentId}`}
                >
                  {d.filename || d.title || "Recommended document"}
                </Link>
              ))
            : empty(
                rec.code === "ORG_OPENAI_KEY_MISSING"
                  ? "Recommendations need the organization's OpenAI key. Ask an admin to add it in Org Settings."
                  : "No recommendations yet.",
              )}
        </Card>
        <Card title="Recently viewed" icon={Clock} state={feed}>
          {feed.data?.recent.length
            ? feed.data.recent.map((d) => (
                <Link
                  className={`block ${link}`}
                  key={d.id}
                  href={`/document?id=${d.id}`}
                >
                  {d.filename}
                </Link>
              ))
            : empty("You haven't opened any documents yet.")}
        </Card>
        <Card title="My tasks" icon={Inbox} state={tasks}>
          <Link className={link} href={`/org/${orgId}/workflow-tasks`}>
            {tasks.data
              ? `${tasks.data.approvals} approvals · ${tasks.data.reviews} reviews`
              : "Open tasks"}
          </Link>
        </Card>
        <Card title="Following" icon={Rss} state={following}>
          {followError && (
            <p role="alert" className={alertBox}>
              {followError}
            </p>
          )}
          {following.data?.length
            ? following.data.map((w) => (
                <div key={w.id} className="flex justify-between gap-2 py-1">
                  {w.href ? (
                    <Link className={link} href={w.href}>
                      {w.label}
                    </Link>
                  ) : (
                    <span>{w.label}</span>
                  )}
                  <button
                    className={link}
                    onClick={async () => {
                      try {
                        const r = await fetch(
                          `/api/org/${orgId}/watches?id=${encodeURIComponent(w.id)}`,
                          { method: "DELETE" },
                        );
                        if (!r.ok) throw Error("Unfollow failed");
                        setFollowing((old) => ({
                          ...old,
                          data: old.data.filter((x) => x.id !== w.id),
                        }));
                      } catch (e) {
                        setFollowError(e.message);
                      }
                    }}
                  >
                    Unfollow
                  </button>
                </div>
              ))
            : empty("Nothing followed yet.")}
        </Card>
      </div>
    </main>
  );
}
