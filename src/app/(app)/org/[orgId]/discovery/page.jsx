"use client";
import {use} from "react";
import Layout from "@/components/layout/Layout";
import {DiscoveryLists} from "@/components/discovery/Discovery";
export default function Page({params}){const {orgId}=use(params);return <Layout orgId={orgId}><DiscoveryLists orgId={orgId}/></Layout>;}
