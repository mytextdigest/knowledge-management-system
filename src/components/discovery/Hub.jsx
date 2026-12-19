"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Follow } from "./Discovery";

const link = "text-primary-600 hover:underline";

// Use the same card surface and empty states as other discovery pages.
function Section({ title, children, empty, count }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="mb-3 font-semibold text-gray-900 dark:text-gray-100">
        {title}
      </h2>
      {count ? (
        children
      ) : (
        <p className="text-sm text-gray-600 dark:text-gray-300">{empty}</p>
      )}
    </section>
  );
}

// Load the permission-filtered hub and keep navigation within the app.
export default function Hub({ orgId, type, id }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    fetch(
      `/api/org/${orgId}/discovery-hub?type=${type}&id=${encodeURIComponent(id)}`,
    )
      .then((r) => {
        if (!r.ok) throw Error("Hub unavailable");
        return r.json();
      })
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [orgId, type, id]);
  if (error)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        {error}
      </p>
    );
  if (!data)
    return (
      <Loader2
        aria-label="Loading"
        className="h-6 w-6 animate-spin text-primary-600"
      />
    );
  return (
    <main className="space-y-5">
      <nav aria-label="Broader terms" className="flex flex-wrap gap-2 text-sm">
        {data.breadcrumbs.map((t) => (
          <span key={t.id}>
            <Link className={link} href={`/org/${orgId}/terms/${t.id}`}>
              {t.label}
            </Link>{" "}
            /{" "}
          </span>
        ))}
        <span>{data.name}</span>
      </nav>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{data.name}</h1>
        <Follow orgId={orgId} targetType={type} targetId={id} />
      </div>
      <p className="text-gray-600 dark:text-gray-300">
        {data.count} accessible documents
        {data.synonyms.length > 0 && ` · ${data.synonyms.join(", ")}`}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          ["Top documents", data.docs, "No documents you can access yet."],
          [
            "Recent changes",
            data.recent,
            "No recent changes in the last 30 days.",
          ],
        ].map(([title, rows, empty]) => (
          <Section key={title} title={title} count={rows.length} empty={empty}>
            {rows.map((d) => (
              <Link
                className={`block ${link}`}
                key={d.id}
                href={`/document?id=${d.id}`}
              >
                {d.filename}
              </Link>
            ))}
          </Section>
        ))}
        {data.related.length > 0 && (
          <Section title="Related terms" count={data.related.length}>
            {data.related.map((t) => (
              <Link
                className={`block ${link}`}
                key={t.id}
                href={`/org/${orgId}/terms/${t.id}`}
              >
                {t.label}
              </Link>
            ))}
          </Section>
        )}
        {data.nearby?.length > 0 && (
          <Section title="Nearby topics" count={data.nearby.length}>
            {data.nearby.map((t) => (
              <Link
                className={`block ${link}`}
                key={t.id}
                href={`/org/${orgId}/topics/${t.id}`}
              >
                {t.name}
              </Link>
            ))}
          </Section>
        )}
        <Section
          title="Experts"
          count={data.experts.length}
          empty="No visible experts."
        >
          {data.experts.map((e) => (
            <Link
              className={`block ${link}`}
              key={`${e.userId}-${e.topicId}`}
              href={`/org/${orgId}/experts?topicId=${encodeURIComponent(e.topicId)}`}
            >
              {e.user.name || "Organization expert"}
            </Link>
          ))}
        </Section>
        <Section
          title="Related decisions and lessons"
          count={data.decisions.length + data.lessons.length}
          empty="No related decisions or lessons."
        >
          {data.decisions.map((d) => (
            <Link
              className={`block ${link}`}
              key={d.id}
              href={`/document?id=${d.documentId}`}
            >
              {d.statement}
            </Link>
          ))}
          {data.lessons.map((l) => (
            <Link
              className={`block ${link}`}
              key={l.id}
              href={`/document?id=${l.documentId}`}
            >
              {l.whatHappened}
            </Link>
          ))}
        </Section>
      </div>
    </main>
  );
}
