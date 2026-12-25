"use client";

import Link from "next/link";
import { ArrowUpRight, Waypoints } from "lucide-react";
import { connectionsOf, describeEdge, nodeHref } from "@/lib/knowledgeGraphView.mjs";
import { cn } from "@/lib/utils";
import { nodeType, outlineButton, panel, primaryButton } from "./graphNodes";

const SHOWN = 8;

function Evidence({ edge }) {
  const { evidence } = edge;
  const names = evidence?.sharedEntities;
  return (
    <>
      <span className="block text-xs text-gray-500 dark:text-gray-400">{describeEdge(edge)}</span>
      {names?.length ? <span className="block text-xs text-gray-500 dark:text-gray-400">Both mention {names.slice(0, 3).join(", ")}</span> : null}
      {edge.type === "conflict" && evidence?.summary ? <span className="block text-xs text-red-700 dark:text-red-300">{evidence.summary}</span> : null}
    </>
  );
}

/** The selected node: what it is, why it is connected, and where to go next. */
export default function GraphInsights({ orgId, node, nodes, edges, isStart, onSelect, onExplore, className }) {
  if (!node) {
    return (
      <aside aria-label="Selected node" className={cn(panel, "p-5 text-sm text-gray-500 dark:text-gray-400", className)}>
        Select a node to see why it is connected.
      </aside>
    );
  }
  const type = nodeType(node.type);
  const connections = connectionsOf(node.id, nodes, edges);
  const href = nodeHref(orgId, node);
  return (
    <aside aria-label="Selected node" className={cn(panel, "flex flex-col gap-5 p-5", className)}>
      <div>
        <p className={cn("flex items-center gap-1.5 text-label font-semibold", type.color)}>
          <type.icon className="h-3.5 w-3.5" aria-hidden /> {type.label}
        </p>
        <h2 className="mt-1.5 break-words text-section font-semibold text-gray-900 dark:text-gray-100">{node.label}</h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{connections.length} direct connection{connections.length === 1 ? "" : "s"} in this graph</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {href ? (
          <Link href={href} className={cn(primaryButton, "h-9 px-3.5")}>Open {type.label.toLowerCase()} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>
        ) : null}
        {isStart ? null : (
          <button type="button" onClick={() => onExplore(node)} className={cn(outlineButton, "h-9")}><Waypoints className="h-3.5 w-3.5" aria-hidden /> Explore from here</button>
        )}
      </div>

      <div className="border-t border-gray-200 pt-4 dark:border-gray-700">
        <h3 className="text-overline uppercase text-(--overline)">Why it is connected</h3>
        {connections.length ? (
          <ul className="mt-2.5 space-y-2">
            {connections.slice(0, SHOWN).map(({ node: other, edges: reasons }) => <Connection key={other.id} node={other} reasons={reasons} onSelect={onSelect} />)}
          </ul>
        ) : <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Nothing in this graph is connected to it.</p>}
        {connections.length > SHOWN ? (
          <details key={node.id} className="mt-2">
            <summary className="cursor-pointer text-label font-semibold text-primary-600 dark:text-primary-300">{connections.length - SHOWN} more</summary>
            <ul className="mt-2 space-y-2">
              {connections.slice(SHOWN).map(({ node: other, edges: reasons }) => <Connection key={other.id} node={other} reasons={reasons} onSelect={onSelect} />)}
            </ul>
          </details>
        ) : null}
      </div>
    </aside>
  );
}

function Connection({ node, reasons, onSelect }) {
  const type = nodeType(node.type);
  return (
    <li>
      <button type="button" onClick={() => onSelect(node)} className="flex w-full items-start gap-2.5 rounded-lg border border-gray-200 px-3 py-2.5 text-left hover:border-primary-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-gray-700 dark:hover:bg-gray-700/50">
        <type.icon className={cn("mt-0.5 h-4 w-4 shrink-0", type.color)} aria-hidden />
        <span className="min-w-0 space-y-0.5">
          <span className="line-clamp-2 break-words text-label font-semibold text-gray-900 dark:text-gray-100">{node.label}<span className="sr-only">, {type.label}</span></span>
          {reasons.map((edge) => <Evidence key={edge.type} edge={edge} />)}
        </span>
      </button>
    </li>
  );
}
