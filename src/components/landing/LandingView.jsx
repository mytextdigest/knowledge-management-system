"use client";

// EKP E1 (F1-M2): the landing page body. Used by the Home page (live data)
// and by Org Settings → Home page (preview as a member). `data` is what
// GET/POST /api/org/[orgId]/landing returns: already filtered for the viewer.

import { useEffect, useState } from "react";
import Link from "next/link";
import { MyHomeSummary } from "@/components/discovery/MyHome";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BarChart3,
  Book,
  Calendar,
  ExternalLink,
  File,
  FileText,
  Folder,
  HelpCircle,
  Inbox,
  Link2,
  Mail,
  Megaphone,
  Rss,
  Search,
  Shield,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
  Wrench,
  Zap,
} from "lucide-react";

export const QUICK_LINK_ICON_COMPONENTS = {
  link: Link2,
  book: Book,
  file: File,
  folder: Folder,
  calendar: Calendar,
  users: Users,
  shield: Shield,
  help: HelpCircle,
  chart: BarChart3,
  mail: Mail,
  wrench: Wrench,
  zap: Zap,
};

const FEATURED_ICONS = {
  document: FileText,
  topic: Tag,
  term: Tag,
  link: ExternalLink,
};
const FEATURED_LABELS = {
  document: "Document",
  topic: "Topic",
  term: "Taxonomy term",
  link: "Link",
};

// Welcome text is Markdown (react-markdown: no raw HTML). External links open in a new tab.
const MARKDOWN = {
  p: (props) => <p className="mb-2 last:mb-0" {...props} />,
  ul: (props) => <ul className="mb-2 list-disc space-y-1 pl-5" {...props} />,
  ol: (props) => <ol className="mb-2 list-decimal space-y-1 pl-5" {...props} />,
  h1: (props) => (
    <h3
      className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      {...props}
    />
  ),
  h2: (props) => (
    <h3
      className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      {...props}
    />
  ),
  h3: (props) => (
    <h4
      className="mb-1 font-semibold text-gray-900 dark:text-gray-100"
      {...props}
    />
  ),
  strong: (props) => (
    <strong
      className="font-semibold text-gray-900 dark:text-gray-100"
      {...props}
    />
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary-600 underline dark:text-primary-400"
    >
      {children}
    </a>
  ),
};

const CARD =
  "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900";

function SmartLink({ href, external, className, children }) {
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function WidgetTitle({ icon: Icon, children, action }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
        <Icon className="h-4 w-4 text-primary-600 dark:text-primary-400" />
        {children}
      </h2>
      {action}
    </div>
  );
}

function SearchWidget({ orgId, preview }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (preview || !q.trim()) return;
        router.push(`/org/${orgId}/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="flex gap-2"
    >
      <div className="relative flex-1">
        <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search the knowledge base"
          aria-label="Search the knowledge base"
          className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm dark:border-gray-700 dark:bg-gray-900"
        />
      </div>
      <button className="rounded-xl bg-primary-600 px-5 text-sm font-medium text-white hover:bg-primary-700">
        Search
      </button>
    </form>
  );
}

function LinkList({ items, empty }) {
  if (!items.length) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.id || item.href}>
          <SmartLink
            href={item.href}
            external={item.external}
            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <span className="truncate">{item.label}</span>
            {item.meta ? (
              <span className="shrink-0 text-xs text-gray-400">
                {item.meta}
              </span>
            ) : null}
          </SmartLink>
        </li>
      ))}
    </ul>
  );
}

function RecommendationsWidget({ orgId, preview }) {
  const [state, setState] = useState({
    loading: !preview,
    items: [],
    error: "",
  });
  useEffect(() => {
    if (preview) return undefined;
    let live = true;
    fetch(`/api/org/${orgId}/recommendations?limit=5`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Unavailable");
        return data.recommendations || [];
      })
      .then((items) => live && setState({ loading: false, items, error: "" }))
      .catch(
        () =>
          live &&
          setState({
            loading: false,
            items: [],
            error: "Recommendations are not available right now.",
          }),
      );
    return () => {
      live = false;
    };
  }, [orgId, preview]);

  return (
    <section className={CARD}>
      <WidgetTitle
        icon={Sparkles}
        action={
          <Link
            href={`/org/${orgId}/recommendations`}
            className="text-xs text-primary-600 hover:underline"
          >
            See all
          </Link>
        }
      >
        Recommended for you
      </WidgetTitle>
      {preview ? (
        <p className="text-sm text-gray-500">
          Each member sees recommendations from their own activity and access.
        </p>
      ) : state.loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : state.error ? (
        <p className="text-sm text-gray-500">{state.error}</p>
      ) : (
        <LinkList
          items={state.items.map((r) => ({
            id: r.documentId,
            label: r.filename,
            href: `/document?id=${r.documentId}`,
          }))}
          empty="No recommendations yet."
        />
      )}
    </section>
  );
}

function TasksWidget({ orgId, preview }) {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    if (preview) return undefined;
    let live = true;
    fetch(`/api/org/${orgId}/task-counts`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => live && setCounts(data))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [orgId, preview]);
  const waiting = counts
    ? (counts.approvals || 0) + (counts.reviews || 0)
    : null;
  return (
    <section className={CARD}>
      <WidgetTitle
        icon={Inbox}
        action={
          <Link
            href={`/org/${orgId}/workflow-tasks`}
            className="text-xs text-primary-600 hover:underline"
          >
            Open My Tasks
          </Link>
        }
      >
        My Tasks
      </WidgetTitle>
      {preview ? (
        <p className="text-sm text-gray-500">
          Each member sees their own approvals and reviews.
        </p>
      ) : waiting === null ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : waiting === 0 ? (
        <p className="text-sm text-gray-500">Nothing waiting for you.</p>
      ) : (
        <p className="text-sm text-gray-700 dark:text-gray-200">
          <span className="text-2xl font-semibold text-primary-600 dark:text-primary-400">
            {waiting}
          </span>{" "}
          waiting: {counts.approvals || 0} approval
          {counts.approvals === 1 ? "" : "s"}, {counts.reviews || 0} review
          {counts.reviews === 1 ? "" : "s"}
        </p>
      )}
    </section>
  );
}

function AnnouncementsWidget({ announcements }) {
  return (
    <section className={CARD}>
      <WidgetTitle icon={Megaphone}>Announcements</WidgetTitle>
      {announcements.length ? (
        <ul className="space-y-3">
          {announcements.map((a, i) => (
            <li
              key={`${a.title}-${i}`}
              className="rounded-xl border-l-4 border-primary-500 bg-primary-50/60 px-3 py-2 dark:bg-primary-950/30"
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {a.title}
              </p>
              {a.text ? (
                <p className="mt-0.5 whitespace-pre-line text-sm text-gray-600 dark:text-gray-300">
                  {a.text}
                </p>
              ) : null}
              {a.endDate ? (
                <p className="mt-1 text-xs text-gray-400">Until {a.endDate}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">No announcements right now.</p>
      )}
    </section>
  );
}

export default function LandingView({
  orgId,
  data,
  logoUrl = null,
  preview = false,
}) {
  const widgets = data.widgets || [];
  const has = (id) => widgets.includes(id);
  // Widgets after search, in the admin's order.
  const order = widgets.filter((id) => id !== "search");

  const renderWidget = (id) => {
    if (id === "myHome")
      return (
        <section key={id} className={CARD}>
          <WidgetTitle
            icon={Rss}
            action={
              <Link
                href={`/org/${orgId}/home`}
                className="text-xs text-primary-600 hover:underline"
              >
                Open
              </Link>
            }
          >
            My Feed
          </WidgetTitle>
          <MyHomeSummary orgId={orgId} preview={preview} />
        </section>
      );
    if (id === "recommendations")
      return <RecommendationsWidget key={id} orgId={orgId} preview={preview} />;
    if (id === "tasks")
      return <TasksWidget key={id} orgId={orgId} preview={preview} />;
    if (id === "announcements")
      return (
        <AnnouncementsWidget
          key={id}
          announcements={data.announcements || []}
        />
      );
    if (id === "recent") {
      return (
        <section key={id} className={CARD}>
          <WidgetTitle
            icon={FileText}
            action={
              <Link
                href={`/org/${orgId}/repository`}
                className="text-xs text-primary-600 hover:underline"
              >
                Repository
              </Link>
            }
          >
            Recently published
          </WidgetTitle>
          <LinkList
            items={(data.recent || []).map((d) => ({
              ...d,
              meta: d.createdAt
                ? new Date(d.createdAt).toLocaleDateString()
                : null,
            }))}
            empty="Nothing published yet."
          />
        </section>
      );
    }
    if (id === "trending") {
      return (
        <section key={id} className={CARD}>
          <WidgetTitle icon={TrendingUp}>Trending topics</WidgetTitle>
          {(data.trending || []).length ? (
            <div className="flex flex-wrap gap-2">
              {data.trending.map((t) => (
                <Link
                  key={t.id}
                  href={
                    // Only org-wide (repository) topics have a hub.
                    t.scope === "repository"
                      ? `/org/${orgId}/topics/${t.id}`
                      : t.href
                  }
                  className="rounded-full border border-gray-200 px-3 py-1 text-sm text-gray-700 hover:border-primary-400 hover:text-primary-700 dark:border-gray-700 dark:text-gray-200"
                >
                  {t.label}{" "}
                  <span className="text-xs text-gray-400">
                    {t.documentCount}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No topics yet.</p>
          )}
        </section>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div
          className="h-1.5 bg-primary-600"
          style={{
            background:
              "linear-gradient(90deg, var(--primary-600), var(--brand-accent, var(--primary-400)))",
          }}
        />
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              className="h-16 w-16 shrink-0 rounded-xl object-contain"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-50 sm:text-3xl">
              {data.title}
            </h1>
            {data.welcome ? (
              <div className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={MARKDOWN}
                >
                  {data.welcome}
                </ReactMarkdown>
              </div>
            ) : null}
            {has("search") ? (
              <div className="mt-5 max-w-2xl">
                <SearchWidget orgId={orgId} preview={preview} />
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {(data.quickLinks || []).length > 0 && (
        <nav
          aria-label="Quick links"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        >
          {data.quickLinks.map((l, i) => {
            const Icon = QUICK_LINK_ICON_COMPONENTS[l.icon] || Link2;
            return (
              <a
                key={`${l.url}-${i}`}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 rounded-2xl border border-gray-200 bg-white p-4 text-center text-sm font-medium text-gray-700 shadow-sm hover:border-primary-400 hover:text-primary-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                <span className="rounded-xl bg-primary-50 p-2 text-primary-600 dark:bg-primary-950/40 dark:text-primary-300">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="line-clamp-2">{l.label}</span>
              </a>
            );
          })}
        </nav>
      )}

      {(data.featured || []).length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Featured
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.featured.map((item, i) => {
              const Icon = FEATURED_ICONS[item.type] || FileText;
              return (
                <SmartLink
                  key={`${item.type}-${item.id || item.href}-${i}`}
                  href={item.href}
                  external={item.external}
                  className="group flex gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm hover:border-primary-400 dark:border-gray-700 dark:bg-gray-900"
                >
                  <span className="h-fit rounded-xl bg-primary-50 p-2 text-primary-600 dark:bg-primary-950/40 dark:text-primary-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900 group-hover:text-primary-700 dark:text-gray-100">
                      {item.label}
                    </span>
                    <span className="block text-xs text-gray-400">
                      {FEATURED_LABELS[item.type]}
                      {item.replaced ? " · newer version" : ""}
                    </span>
                    {item.caption ? (
                      <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300">
                        {item.caption}
                      </span>
                    ) : null}
                  </span>
                </SmartLink>
              );
            })}
          </div>
        </section>
      )}

      {order.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {order.map(renderWidget)}
        </div>
      )}
    </div>
  );
}
