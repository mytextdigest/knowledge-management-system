"use client";

import { use } from "react";
import Layout from "@/components/layout/Layout";
import Hub from "@/components/discovery/Hub";

// Render the hub inside the organization layout.
export default function Page({ params }) {
  const { orgId, topicId } = use(params);
  return (
    <Layout orgId={orgId}>
      <Hub orgId={orgId} type="topic" id={topicId} />
    </Layout>
  );
}
