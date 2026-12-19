"use client";

import { ChevronDown, ChevronRight, ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const chip =
  "inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50";

function findLabel(buckets, termId) {
  for (const b of buckets) {
    if (b.termId === termId) return b.label;
    const inner = findLabel(b.children || [], termId);
    if (inner) return inner;
  }
  return null;
}

function Bucket({ bucket, selected, onSelect, orgId }) {
  const [open, setOpen] = useState(true);
  const active = selected === bucket.termId;
  const hasChildren = bucket.children.length > 0;
  return (
    <li>
      <div className="group flex items-center gap-1">
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Collapse" : "Expand"}
            className="rounded p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
          >
            {open ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="w-[18px]" />
        )}
        <button
          type="button"
          aria-pressed={active}
          onClick={() => onSelect(bucket.termId)}
          className={`flex flex-1 items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm ${
            active
              ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
              : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700/50"
          }`}
        >
          <span className="truncate">{bucket.label}</span>
          <span className="rounded-full bg-gray-100 px-2 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">
            {bucket.count}
          </span>
        </button>
        {orgId && (
          <Link
            className="text-gray-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-primary-600"
            href={`/org/${orgId}/terms/${bucket.termId}`}
            title={`Open ${bucket.label} hub`}
            aria-label={`Open ${bucket.label} hub`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      {hasChildren && open ? (
        <ul className="ml-4 mt-0.5 space-y-0.5 border-l border-gray-200 pl-2 dark:border-gray-700">
          {bucket.children.map((c) => (
            <Bucket
              key={c.termId}
              bucket={c}
              orgId={orgId}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

// Shared taxonomy facet panel (search page and repository). Hidden when the
// org has no facet fields and nothing is selected.
export default function FacetPanel({
  orgId,
  facets = [],
  selected = {},
  onChange,
}) {
  const selectedIds = Object.keys(selected);
  if (!facets.length && !selectedIds.length) return null;
  const toggle = (fieldId, termId) => {
    const next = { ...selected };
    if (next[fieldId] === termId) delete next[fieldId];
    else next[fieldId] = termId;
    onChange(next);
  };
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Taxonomy facets
        </h2>
        {selectedIds.length ? (
          <button
            type="button"
            onClick={() => onChange({})}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Clear all
          </button>
        ) : null}
      </div>
      {selectedIds.length ? (
        <div className="flex flex-wrap gap-2">
          {selectedIds.map((fieldId) => {
            const field = facets.find((f) => f.fieldId === fieldId);
            const term = field
              ? findLabel(field.buckets, selected[fieldId])
              : null;
            return (
              <button
                key={fieldId}
                type="button"
                className={chip}
                onClick={() => toggle(fieldId, selected[fieldId])}
              >
                {field?.label || "Filter"}: {term || "selected"}{" "}
                <X className="h-3 w-3" />
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {facets.map((f) => (
          <div key={f.fieldId}>
            <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
              {f.label}
            </h3>
            {f.buckets.length ? (
              <ul className="space-y-0.5">
                {f.buckets.map((b) => (
                  <Bucket
                    key={b.termId}
                    bucket={b}
                    orgId={orgId}
                    selected={selected[f.fieldId]}
                    onSelect={(id) => toggle(f.fieldId, id)}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No tagged documents.
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
