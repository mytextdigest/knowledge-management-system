"use client";

import Link from "next/link";
import { restoreFacetSelection } from "@/lib/discovery/filters.mjs";
import { SavedMenu, WatchProvider } from "@/components/discovery/Discovery";
import { CategoryChips, Pagination } from "@/components/repository/ListingControls";
import RepositoryDocumentCard from "@/components/repository/RepositoryDocumentCard";
import FacetPanel from "@/components/taxonomy/FacetPanel";
import RepositoryFilters, { controlClass, SearchBox, SortSelect } from "@/components/repository/RepositoryFilters";
import RepositorySplitView from "@/components/repository/RepositorySplitView";
import RepositoryStats from "@/components/repository/RepositoryStats";
import RepositoryTable from "@/components/repository/RepositoryTable";
import UploadToRepositoryModal from "@/components/repository/UploadToRepositoryModal";
import NewFromTemplateButton from "@/components/assets/NewFromTemplateButton";
import Layout from "@/components/layout/Layout";
import Popover from "@/components/ui/Popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRepositoryView } from "@/hooks/useRepositoryView";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, Columns2, Tags, Upload } from "lucide-react";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";

// Filter names whose query param (GET /api/org/[orgId]/repository, and this
// page's own URL) is different.
const FILTER_PARAM_MAP = { departmentId: "dept" };

const initialFilters = {
  departmentId: "",
  category: "",
  lifecycle: "",
  fileType: "",
  dateFrom: "",
  dateTo: "",
  search: "",
  sourceProvider: "",
  ownerId: "",
};

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";

function listingParams({ filters, facets, sort, page }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(FILTER_PARAM_MAP[key] || key, value);
  for (const [field, term] of Object.entries(facets)) params.append("facet", `${field}:${term}`);
  if (sort) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params;
}

export default function RepositoryPage({ params }) {
  const { orgId } = use(params);
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const [filters, setFilters] = useState(initialFilters);
  const [selectedFacets, setSelectedFacets] = useState({});
  const [sort, setSort] = useState(""); // "" is the usual order
  const [page, setPage] = useState(1);
  const [restored, setRestored] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [listing, setListing] = useState({ total: 0, totalPages: 1, pageSize: 20, sort: "newest" });
  const [facets, setFacets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchEventId, setSearchEventId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState(null);

  const [view, setView] = useRepositoryView();
  const wide = useMediaQuery("(min-width: 768px)", true); // the table needs room; phones get cards
  const [selected, setSelected] = useState(() => new Set());
  const [previewId, setPreviewId] = useState(null);
  const [openDocument, setOpenDocument] = useState(null); // kept when a filter drops it from the list
  const [previewError, setPreviewError] = useState("");

  const [departments, setDepartments] = useState([]);
  const [orgRole, setOrgRole] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const latestRequestId = useRef(0);
  const categoriesFor = useRef(null);
  const stepTo = useRef(null); // "first" | "last": which document to open once the next page loads
  const isSuperAdmin = orgRole === "super_admin";
  const canUpload = orgRole !== null && orgRole !== "guest";

  const query = useMemo(
    () => listingParams({ filters, facets: selectedFacets, sort, page }).toString(),
    [filters, selectedFacets, sort, page],
  );

  // Every change to what is listed starts again at page 1, in the same update.
  const changeListing = useCallback((change) => {
    change();
    setPage(1);
    setSelected(new Set());
  }, []);
  const changeFilters = useCallback((next) => changeListing(() => setFilters(next)), [changeListing]);
  const changeFacets = (next) => changeListing(() => setSelectedFacets(next));
  const changeSort = (next) => changeListing(() => setSort(next));
  const changePage = (next) => { setPage(next); setSelected(new Set()); };

  // --- URL: filters, sort, page and the open document --------------------------
  const path = `/org/${orgId}/repository`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const p = new URLSearchParams(window.location.search);
      const next = {};
      for (const key of Object.keys(initialFilters)) next[key] = p.get(key) || p.get(FILTER_PARAM_MAP[key] || key) || "";
      setFilters(next);
      setSort(p.get("sort") || "");
      setPage(Math.max(1, parseInt(p.get("page") || "1", 10) || 1));
      setPreviewId(p.get("doc") || null);
      try {
        setSelectedFacets(restoreFacetSelection(p));
      } catch (e) {
        setError(e.message);
        setLoading(false);
        return;
      }
      setRestored(true);
    };
    restore();
    window.addEventListener("popstate", restore); // browser Back and Forward
    return () => window.removeEventListener("popstate", restore);
  }, [path]);

  useEffect(() => {
    if (!restored || window.location.pathname !== path) return;
    const next = new URLSearchParams(query);
    if (previewId) next.set("doc", previewId);
    const search = next.toString() ? `?${next}` : "";
    if (search === window.location.search) return;
    const url = `${path}${search}`;
    // Opening the preview is a step Back undoes; everything else replaces the URL.
    const opening = previewId && !new URLSearchParams(window.location.search).has("doc");
    if (opening) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, [query, previewId, restored, path]);

  // --- Loading -----------------------------------------------------------------
  const loadRepository = useCallback(async ({ quiet = false } = {}) => {
    // Only the most recently issued request may update state, so a slow stale
    // response can't overwrite a newer one.
    const requestId = ++latestRequestId.current;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/org/${orgId}/repository?${query}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The repository couldn't be loaded. Please try again.");
      if (requestId !== latestRequestId.current) return;

      const docs = data.documents || [];
      // An old link, or documents removed since: go to the last page there is.
      if (!docs.length && data.totalPages >= 1 && page > data.totalPages) {
        setPage(data.totalPages);
        return;
      }
      setDocuments(docs);
      setSearchEventId(data.searchEventId || null);
      setFacets(data.facets || []);
      setListing({ total: data.total ?? 0, totalPages: data.totalPages || 1, pageSize: data.pageSize || 20, sort: data.sort });

      // The API can't count other categories inside a category search: keep
      // the counts from the same search without a category.
      const base = new URLSearchParams(query);
      for (const key of ["category", "page", "sort"]) base.delete(key);
      if (data.categories) setCategories(data.categories);
      else if (categoriesFor.current !== base.toString()) setCategories([]);
      categoriesFor.current = base.toString();

      if (stepTo.current && docs.length) {
        const next = stepTo.current === "first" ? docs[0] : docs[docs.length - 1];
        setOpenDocument(next);
        setPreviewId(next.id);
      }
    } catch (err) {
      if (requestId !== latestRequestId.current) return;
      setError(err.message);
      setDocuments([]);
      setListing((l) => ({ ...l, total: 0, totalPages: 1 }));
      setSearchEventId(null);
    } finally {
      if (requestId === latestRequestId.current) {
        stepTo.current = null;
        setLoading(false);
      }
    }
  }, [orgId, query, page]);

  // The numbers bar is for super admins only; the API refuses everyone else.
  const loadStats = useCallback(async () => {
    if (!isSuperAdmin) return;
    const res = await fetch(`/api/org/${orgId}/repository/stats`).catch(() => null);
    if (res?.ok) setStats(await res.json());
  }, [orgId, isSuperAdmin]);

  useEffect(() => { if (restored) loadRepository(); }, [loadRepository, restored]);
  useEffect(() => { loadStats(); }, [loadStats]);

  useEffect(() => {
    const get = (path) => fetch(`/api/org/${orgId}/${path}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    get("department").then((data) => setDepartments(Array.isArray(data) ? data : []));
    get("settings").then((data) => setOrgRole(data?.role || null));
  }, [orgId]);

  // --- Preview -----------------------------------------------------------------
  const index = documents.findIndex((d) => d.id === previewId);
  const previewDocument = index >= 0 ? documents[index] : openDocument?.id === previewId ? openDocument : null;
  const missingId = previewId && !previewDocument && !loading ? previewId : null;

  // A shared or refreshed link can name a document that isn't on this page of the list.
  useEffect(() => {
    if (!missingId) return;
    let live = true;
    setPreviewError("");
    fetch(`/api/org/${orgId}/repository?documentId=${encodeURIComponent(missingId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((data) => {
        if (!live) return;
        const found = data?.documents?.[0];
        if (found) setOpenDocument(found);
        else setPreviewError("This document isn't available. It may have been removed, or you may not have access to it.");
      });
    return () => { live = false; };
  }, [missingId, orgId]);

  const openPreview = useCallback((document) => {
    setOpenDocument(document);
    setPreviewId((current) => {
      if (!current) window.scrollTo({ top: 0 });
      return document.id;
    });
  }, []);
  const closePreview = useCallback(() => { setPreviewId(null); setPreviewError(""); }, []);

  const step = (offset) => {
    if (index < 0 || loading) return undefined;
    const next = documents[index + offset];
    if (next) return () => openPreview(next);
    const nextPage = page + offset;
    if (nextPage < 1 || nextPage > listing.totalPages) return undefined;
    return () => { stepTo.current = offset > 0 ? "first" : "last"; changePage(nextPage); };
  };

  // --- Document changes and search analytics -------------------------------------
  const applyChange = useCallback((documentId, patch) => {
    const update = (d) => (d?.id === documentId ? { ...d, ...patch } : d);
    setDocuments((prev) => prev.map(update));
    setOpenDocument(update);
    if ("classificationStatus" in patch) {
      loadStats();
      // Category counts changed. A search isn't repeated: it would be logged as a new one.
      if (!searchEventId) loadRepository({ quiet: true });
    }
  }, [loadRepository, loadStats, searchEventId]);

  function recordSearchClick(document) {
    fetch(`/api/org/${orgId}/search/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The rank the search gave it, whatever order the list is shown in.
      body: JSON.stringify({ searchEventId, documentId: document.id, rank: document.searchRank }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        // The document page adds its reading time to this click (E30.3 dwell).
        if (data?.clickId) {
          try { sessionStorage.setItem(`kms.searchClick.${document.id}`, data.clickId); } catch {}
        }
      })
      .catch(() => {});
  }
  const onSearchResultOpen = searchEventId ? recordSearchClick : undefined;

  // --- Rendering -----------------------------------------------------------------
  const facetCount = Object.keys(selectedFacets).length;
  const filterCount = Object.entries(filters).filter(([key, value]) => value && !["search", "category"].includes(key)).length + facetCount;
  const filtered = filterCount > 0 || Boolean(filters.search || filters.category);
  const chips = (small) => (
    <CategoryChips small={small} categories={categories} total={listing.total} value={filters.category} onChange={(category) => changeFilters({ ...filters, category })} />
  );
  const pagination = (compact) =>
    documents.length ? <Pagination compact={compact} page={page} {...listing} count={documents.length} onPageChange={changePage} /> : null;
  const extraFilters = (
    <>
      {facets.length || facetCount ? (
        <Popover
          label={facetCount ? `Taxonomy filters, ${facetCount} on` : "Taxonomy filters"}
          align="start"
          className={cn(controlClass, facetCount && "border-primary-600 font-medium text-primary-600 dark:border-primary-400 dark:text-primary-300")}
          panelClassName="w-[min(720px,calc(100vw-16px))]"
          trigger={<><Tags className="h-4 w-4" aria-hidden /> Taxonomy{facetCount ? ` · ${facetCount}` : ""} <ChevronDown className="h-3.5 w-3.5 text-gray-500" aria-hidden /></>}
        >
          {() => <FacetPanel orgId={orgId} facets={facets} selected={selectedFacets} onChange={changeFacets} />}
        </Popover>
      ) : null}
      <SavedMenu orgId={orgId} filters={filters} facets={selectedFacets} orgRole={orgRole} className={controlClass} />
    </>
  );
  const filterProps = {
    filters, departments, onChange: changeFilters, userId, showSource: true, extra: extraFilters,
  };

  const listBody =
    loading && !documents.length ? (
      <div role="status" aria-label="Loading documents" className="divide-y divide-gray-100 dark:divide-gray-700">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex h-[62px] items-center gap-3 px-4">
            <span className="h-9 w-9 animate-pulse rounded-md bg-gray-100 dark:bg-gray-700" />
            <span className="h-3.5 w-1/3 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
            <span className="ml-auto h-3.5 w-1/4 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
          </div>
        ))}
      </div>
    ) : !documents.length ? (
      <div className="px-6 py-14 text-center">
        <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">
          {error ? "Documents couldn't be loaded" : filtered ? "No documents match" : "No documents yet"}
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {error ? "Try again in a moment." : filtered ? "Try fewer filters or a different search." : "Upload a document, or write one from a template, to start your organization's knowledge base."}
        </p>
        {error || filtered ? (
          <button
            type="button"
            onClick={() => (error ? loadRepository() : changeListing(() => { setFilters(initialFilters); setSelectedFacets({}); }))}
            className="mt-4 text-sm font-semibold text-primary-600 hover:underline dark:text-primary-300"
          >
            {error ? "Try again" : "Clear search and filters"}
          </button>
        ) : null}
      </div>
    ) : view === "table" && wide ? (
      <RepositoryTable
        documents={documents}
        orgId={orgId}
        departments={departments}
        sort={sort}
        onSortChange={changeSort}
        selected={selected}
        onSelectedChange={setSelected}
        onPreview={openPreview}
        onChange={applyChange}
        onSearchResultOpen={onSearchResultOpen}
      />
    ) : (
      <div className="grid gap-4 p-2 sm:grid-cols-2 xl:grid-cols-3">
        {documents.map((document) => (
          <RepositoryDocumentCard
            key={document.id}
            document={document}
            orgId={orgId}
            departments={departments}
            onChange={applyChange}
            onPreview={() => openPreview(document)}
            onSearchResultOpen={onSearchResultOpen ? () => onSearchResultOpen(document) : undefined}
          />
        ))}
      </div>
    );

  return (
    <Layout orgId={orgId} compactSidebar={Boolean(previewId)}>
      <WatchProvider key={orgId} orgId={orgId}>
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Knowledge Repository</h1>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Browse, filter, and upload organization knowledge documents, or write one from a template.
              </p>
              <Link className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline dark:text-primary-300" href={`/org/${orgId}/search`}>
                Open Knowledge Search <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
            {canUpload ? (
              <div className="flex flex-wrap items-center gap-4">
                {/* E14: write a How-To, FAQ, SOP… in KMS from a template */}
                <NewFromTemplateButton orgId={orgId} isSuperAdmin={isSuperAdmin} />
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="inline-flex h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Upload className="h-4 w-4" aria-hidden /> Upload Document
                </button>
              </div>
            ) : null}
          </div>

          {error ? (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              {error}
            </div>
          ) : null}

          {previewId ? (
            <RepositorySplitView
              documents={documents}
              document={previewDocument}
              documentError={previewError}
              position={index >= 0 ? (page - 1) * listing.pageSize + index + 1 : null}
              total={listing.total}
              orgId={orgId}
              departments={departments}
              loading={loading}
              search={<SearchBox compact value={filters.search} onSearch={(search) => changeFilters({ ...filters, search })} />}
              filters={<RepositoryFilters stacked {...filterProps} />}
              filterCount={filterCount}
              chips={chips(true)}
              sort={<SortSelect sort={sort} activeSort={listing.sort} searching={Boolean(filters.search)} onSortChange={changeSort} className="w-[150px]" />}
              pagination={listing.totalPages > 1 ? pagination(true) : null}
              onSelect={(document) => { onSearchResultOpen?.(document); openPreview(document); }}
              onPrevious={step(-1)}
              onNext={step(1)}
              onClose={closePreview}
              onChange={applyChange}
              onSearchResultOpen={onSearchResultOpen}
            />
          ) : (
            <>
              {isSuperAdmin ? <RepositoryStats stats={stats} /> : null}
              <RepositoryFilters {...filterProps} sort={sort} activeSort={listing.sort} onSortChange={changeSort} view={view} onViewChange={wide ? setView : undefined} />
              <section aria-label="Documents" aria-busy={loading} className={cn(panel, "overflow-hidden")}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3.5 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">Documents</h2>
                    <span className="rounded-full bg-primary-50 px-[9px] py-[3px] text-pill font-semibold text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">{listing.total}</span>
                    {selected.size ? (
                      <span className="ml-2 text-label text-gray-600 dark:text-gray-300" role="status">
                        {selected.size} selected ·{" "}
                        <button type="button" onClick={() => setSelected(new Set())} className="font-medium text-primary-600 hover:underline dark:text-primary-300">Clear</button>
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-5">
                    {chips(false)}
                    <button
                      type="button"
                      onClick={() => openPreview(documents[0])}
                      disabled={!documents.length}
                      aria-label="Open split view"
                      title="Open split view"
                      className="shrink-0 rounded text-primary-600 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 dark:text-primary-300"
                    >
                      <Columns2 className="h-6 w-6" aria-hidden />
                    </button>
                  </div>
                </div>
                <div className={cn("transition-opacity", loading && documents.length && "opacity-60")}>{listBody}</div>
                {documents.length ? <div className="border-t border-gray-100 dark:border-gray-700">{pagination(false)}</div> : null}
              </section>
            </>
          )}

          <UploadToRepositoryModal
            orgId={orgId}
            userId={userId}
            departments={departments}
            open={canUpload && uploadOpen}
            onClose={() => setUploadOpen(false)}
            onUploaded={() => { loadRepository(); loadStats(); }}
          />
        </div>
      </WatchProvider>
    </Layout>
  );
}
