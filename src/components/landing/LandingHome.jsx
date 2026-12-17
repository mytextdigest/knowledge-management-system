"use client";

// EKP E1.1 (F1-M2): Home. Loads the landing page as the signed-in user sees it.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Settings } from "lucide-react";
import Layout from "@/components/layout/Layout";
import LandingView from "./LandingView";

export default function LandingHome({ orgId }) {
  const [data, setData] = useState(null);
  const [branding, setBranding] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/org/${orgId}/landing`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Unable to load the landing page");
        if (live) setData(json);
      })
      .catch((e) => live && setError(e.message));
    fetch(`/api/org/${orgId}/branding`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => live && setBranding(json))
      .catch(() => {});
    return () => { live = false; };
  }, [orgId]);

  return (
    <Layout orgId={orgId}>
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        {branding?.editable && (
          <div className="flex justify-end">
            <Link href={`/org/${orgId}/settings?tab=landing`} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-primary-600">
              <Settings className="h-3.5 w-3.5" />
              Customize this page
            </Link>
          </div>
        )}
        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
        ) : !data ? (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-3xl bg-gray-200 dark:bg-gray-800" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-40 animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800" />
              <div className="h-40 animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800" />
            </div>
          </div>
        ) : (
          <LandingView orgId={orgId} data={data} logoUrl={branding?.logoUrl} />
        )}
      </div>
    </Layout>
  );
}
