"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, Minus, Plus, RefreshCw, Scan, Search } from "lucide-react";
import { IconButton } from "@/components/repository/DocumentParts";
import { labelLines, layoutGraph, linesBetween, matchNodes } from "@/lib/knowledgeGraphView.mjs";
import { cn } from "@/lib/utils";
import GraphInsights from "./GraphInsights";
import { NODE_TYPES, nodeType, outlineButton, panel } from "./graphNodes";

const LINE = {
  normal: "text-gray-300 dark:text-gray-600",
  suggested: "text-gray-400 dark:text-gray-500",
  conflict: "text-red-500 dark:text-red-400",
};
const MAX_ZOOM = 4;
const WHOLE = { zoom: 1, x: 0, y: 0 }; // x, y: how far the middle has moved

export default function ProgressiveKnowledgeGraph({ orgId, data, selectedId, startId, busy, onSelect, onExplore, onRegenerate, footer }) {
  const { nodes, edges } = data;
  const [hidden, setHidden] = useState(() => (startId?.startsWith("entity:") ? [] : ["entity"]));
  const [query, setQuery] = useState("");
  const [view, setView] = useState(WHOLE);
  const [fullscreen, setFullscreen] = useState(false);
  const areaRef = useRef(null);
  const svgRef = useRef(null);
  const drag = useRef(null);

  const counts = useMemo(() => {
    const result = {};
    for (const node of nodes) result[node.type] = (result[node.type] || 0) + 1;
    return result;
  }, [nodes]);
  // Never an empty map because its only nodes start hidden.
  const visible = useMemo(() => {
    const shown = nodes.filter((node) => !hidden.includes(node.type) || node.id === startId);
    return shown.length || hidden.join() !== "entity" ? shown : nodes;
  }, [nodes, hidden, startId]);
  const { positions, bounds, lines } = useMemo(() => {
    const ids = new Set(visible.map((node) => node.id));
    const between = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target));
    return { ...layoutGraph(visible, between), lines: linesBetween(between) };
  }, [visible, edges]);
  useEffect(() => setView(WHOLE), [bounds]);

  const selected = nodes.find((node) => node.id === selectedId) || null;
  const matches = useMemo(() => matchNodes(nodes, query), [nodes, query]);
  const searching = query.trim() !== "";
  const matched = useMemo(() => new Set(matches.map((node) => node.id)), [matches]);
  const near = useMemo(() => {
    const ids = new Set([selectedId]);
    for (const line of lines) {
      if (line.source === selectedId) ids.add(line.target);
      if (line.target === selectedId) ids.add(line.source);
    }
    return ids;
  }, [lines, selectedId]);
  const faded = (id) => (searching ? !matched.has(id) : positions.has(selectedId) && !near.has(id));

  // Choosing something from a hidden type shows that type.
  const select = (node) => {
    setHidden((types) => (types.includes(node.type) ? types.filter((type) => type !== node.type) : types));
    onSelect(node);
  };
  const findNext = (event) => {
    event.preventDefault();
    if (!matches.length) return;
    select(matches[(matches.findIndex((node) => node.id === selectedId) + 1) % matches.length]);
  };

  const size = { width: bounds.width / view.zoom, height: bounds.height / view.zoom };
  const corner = { x: bounds.x + bounds.width / 2 + view.x - size.width / 2, y: bounds.y + bounds.height / 2 + view.y - size.height / 2 };
  const moveTo = (zoom, x, y) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
    const limitX = (bounds.width / 2) * (1 - 1 / next);
    const limitY = (bounds.height / 2) * (1 - 1 / next);
    setView({ zoom: next, x: Math.min(limitX, Math.max(-limitX, x)), y: Math.min(limitY, Math.max(-limitY, y)) });
  };

  const startDrag = (event) => {
    if (event.button || view.zoom === 1) return;
    drag.current = { x: event.clientX, y: event.clientY, from: view, moved: false };
  };
  const onDrag = (event) => {
    const from = drag.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.moved && Math.hypot(dx, dy) < 5) return;
    if (!from.moved) {
      // From here the pointer belongs to the map, so letting go over a node doesn't select it.
      from.moved = true;
      svgRef.current.setPointerCapture?.(event.pointerId);
    }
    const box = svgRef.current.getBoundingClientRect();
    const scale = Math.min(box.width / size.width, box.height / size.height) || 1;
    moveTo(from.from.zoom, from.from.x - dx / scale, from.from.y - dy / scale);
  };
  const endDrag = () => { drag.current = null; };

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(areaRef.current) && document.fullscreenElement === areaRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await areaRef.current?.requestFullscreen();
    } catch {
      // The browser refused; the normal view keeps working.
    }
  };

  return (
    <div ref={areaRef} className={cn("grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_330px]", fullscreen && "h-full overflow-auto bg-background p-4 dark:bg-gray-900")}>
      <section aria-label="Knowledge graph" aria-busy={busy} className={cn(panel, "min-w-0 overflow-hidden")}>
        <div className="flex flex-wrap items-center gap-2.5 border-b border-gray-200 p-3 dark:border-gray-700">
          <form role="search" onSubmit={findNext} className="flex h-[42px] min-w-0 flex-1 basis-60 items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3.5 focus-within:ring-2 focus-within:ring-ring dark:border-gray-600 dark:bg-gray-900">
            <Search className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
            <input
              type="search"
              aria-label="Find in this graph"
              placeholder="Find in this graph…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
            />
            <span role="status" className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{searching ? (matches.length ? `${matches.length} found` : "Not found") : ""}</span>
            <button type="submit" disabled={!matches.length} className={searching && matches.length ? "shrink-0 text-label font-semibold text-primary-600 hover:underline dark:text-primary-300" : "sr-only"}>Next</button>
          </form>
          <button type="button" onClick={onRegenerate} disabled={busy} className={outlineButton}>
            <RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} aria-hidden /> Regenerate
          </button>
          <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit full screen" : "Full screen"} title={fullscreen ? "Exit full screen (Esc)" : "Full screen"} className={cn(outlineButton, "w-[42px] px-0")}>
            {fullscreen ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
          </button>
        </div>

        <div role="group" aria-label="Show or hide" className="flex flex-wrap gap-2 px-3 pt-3">
          {Object.entries(NODE_TYPES).filter(([type]) => counts[type]).map(([type, { label, plural, color }]) => {
            const on = !hidden.includes(type) || visible === nodes;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={on}
                title={`${on ? "Hide" : "Show"} ${plural.toLowerCase()}`}
                onClick={() => setHidden(on ? [...hidden.filter((t) => t !== type), type] : hidden.filter((t) => t !== type))}
                className={cn("inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-label font-medium hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-gray-700", on ? "border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-300" : "border-dashed border-gray-300 text-gray-500 dark:border-gray-600 dark:text-gray-400")}
              >
                <span className={cn("h-2.5 w-2.5 rounded-full", color, on ? "bg-current" : "border-2 border-current")} aria-hidden />
                <span className={cn("font-bold", on && "text-gray-900 dark:text-gray-100")}>{counts[type]}</span>
                {counts[type] === 1 ? label : plural}
              </button>
            );
          })}
        </div>

        <div className="relative m-3 rounded-lg bg-surface-subtle">
          <svg
            ref={svgRef}
            viewBox={`${corner.x} ${corner.y} ${size.width} ${size.height}`}
            role="group"
            aria-label={`Map of ${visible.length} connected items`}
            onPointerDown={startDrag}
            onPointerMove={onDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={cn("block w-full select-none", fullscreen ? "h-[calc(100dvh-14rem)] min-h-[420px]" : "h-[460px] md:h-[600px]", view.zoom > 1 && "cursor-grab touch-none active:cursor-grabbing")}
          >
            {lines.map((line) => {
              const a = positions.get(line.source);
              const b = positions.get(line.target);
              const active = line.source === selectedId || line.target === selectedId;
              const strong = active && !searching;
              return (
                <line
                  key={line.key}
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="currentColor"
                  strokeWidth={strong ? 2.2 : 1.3}
                  strokeDasharray={line.kind === "suggested" ? "6 5" : undefined}
                  className={strong && line.kind !== "conflict" ? "text-primary-400" : LINE[line.kind]}
                />
              );
            })}
            {visible.map((node) => {
              const { x, y } = positions.get(node.id);
              const { icon: Icon, label, color } = nodeType(node.type);
              const active = node.id === selectedId;
              const r = active ? 23 : 18;
              const shape = { stroke: "currentColor", strokeWidth: active ? 3.5 : 2, className: "fill-white dark:fill-gray-900" };
              return (
                <g
                  key={node.id}
                  transform={`translate(${x},${y})`}
                  onClick={() => onSelect(node)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(node); } }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label}: ${node.label}`}
                  aria-pressed={active}
                  className={cn("group cursor-pointer outline-none", color)}
                >
                  <title>{`${label}: ${node.label}`}</title>
                  <circle r={r} className="fill-surface-subtle" />
                  <g className={cn("transition-opacity motion-reduce:transition-none", faded(node.id) && "opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100")}>
                    <circle r={r + 5} className="fill-none stroke-transparent group-focus-visible:stroke-ring" strokeWidth="3" />
                    {node.type === "department" ? <rect x={-r} y={-r} width={r * 2} height={r * 2} rx="9" {...shape} /> : <circle r={r} {...shape} />}
                    <Icon x={-8} y={-8} width={16} height={16} aria-hidden />
                    <text y={r + 15} textAnchor="middle" fontSize="12" fontWeight={active ? 700 : 500} strokeWidth="3" paintOrder="stroke" className="fill-gray-900 stroke-surface-subtle dark:fill-gray-100">
                      {labelLines(node.label).map((text, i) => <tspan key={i} x="0" dy={i ? 13 : 0}>{text}</tspan>)}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
          {visible.length ? null : <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-gray-500 dark:text-gray-400">Every type is hidden. Select one above to show it.</p>}
          <div className="absolute bottom-3 right-3 flex gap-1.5">
            <IconButton icon={Minus} label="Zoom out" disabled={view.zoom <= 1} onClick={() => moveTo(view.zoom / 1.4, view.x, view.y)} />
            <IconButton icon={Plus} label="Zoom in" disabled={view.zoom >= MAX_ZOOM} onClick={() => {
              const at = view.zoom === 1 ? positions.get(selectedId) : null; // the first step goes towards the selected node
              moveTo(view.zoom * 1.4, at ? at.x - bounds.x - bounds.width / 2 : view.x, at ? at.y - bounds.y - bounds.height / 2 : view.y);
            }} />
            <IconButton icon={Scan} label="Show the whole graph" disabled={view.zoom === 1} onClick={() => setView(WHOLE)} />
          </div>
        </div>
        <p className="px-4 pb-3.5 text-xs text-(--overline)">{footer}</p>
      </section>

      <GraphInsights orgId={orgId} node={selected} nodes={nodes} edges={edges} isStart={selected?.id === startId} onSelect={select} onExplore={onExplore} />
    </div>
  );
}
