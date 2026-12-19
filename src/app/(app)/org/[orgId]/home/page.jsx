"use client";
import { use } from "react";
import Layout from "@/components/layout/Layout";
import MyHome from "@/components/discovery/MyHome";
export default function Page({ params }) {
  const { orgId } = use(params);
  return (
    <Layout orgId={orgId}>
      <MyHome orgId={orgId} />
    </Layout>
  );
}
