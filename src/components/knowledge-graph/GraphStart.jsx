"use client";

import { Layers, Network } from "lucide-react";
import { cn } from "@/lib/utils";
import { nodeType, outlineButton, primaryButton } from "./graphNodes";

const COUNTS = [["document", "documents"], ["topic", "topics"], ["expert", "experts"], ["decision", "decisions"], ["department", "departments"]];

/** What the page shows before a graph is generated. */
export default function GraphStart({ summary, needsDepartment, departmentName, lastGenerated, onGenerate, onChooseDepartment }) {
  const nothing = summary?.documents === 0;
  return (
    <section aria-label="Generate a graph" className="flex min-h-[640px] flex-col items-center justify-center gap-6 rounded-xl border border-dashed border-gray-300 bg-surface-subtle p-6 text-center">
      <div className="flex flex-col items-center gap-3 py-8 lg:py-12">
        <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
          <Network className="h-6 w-6" aria-hidden />
        </div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Build your knowledge map</h2>
        <p className="max-w-[520px] text-sm leading-5 text-gray-500 dark:text-gray-400">
          {needsDepartment
            ? "Choose a department above to map only what belongs to it."
            : nothing
              ? `There are no documents you can open ${departmentName ? `in ${departmentName}` : "in this workspace"} yet, so there is nothing to map.`
              : "The graph connects relationships, projects, topics, experts, decisions and lessons already stored in KMS. Generating it does not call an LLM, so it’s fast and free."}
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={onGenerate} disabled={needsDepartment || nothing} className={primaryButton}>
            <Network className="h-4 w-4" aria-hidden /> Generate graph
          </button>
          <button type="button" onClick={onChooseDepartment} className={outlineButton}>
            <Layers className="h-4 w-4" aria-hidden /> {departmentName ? "Change department" : "Choose a department"}
          </button>
        </div>
      </div>
      {needsDepartment ? null : (
        <>
          <ul aria-label="Ready to map" className="flex flex-wrap justify-center gap-2.5">
            {COUNTS.map(([type, key]) => (
              <li key={key} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 dark:border-gray-700 dark:bg-gray-800">
                <span className={cn("h-2.5 w-2.5 rounded-full bg-current", nodeType(type).color)} aria-hidden />
                <span className="text-nav font-bold text-gray-900 dark:text-gray-100">{summary ? summary[key] : "–"}</span>
                <span className="text-label font-medium text-gray-500 dark:text-gray-400">{summary?.[key] === 1 ? nodeType(type).label : nodeType(type).plural}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-(--overline)">{nothing ? "Nothing to map yet" : "Ready to map"} · last generated {lastGenerated || "never"}</p>
        </>
      )}
    </section>
  );
}
