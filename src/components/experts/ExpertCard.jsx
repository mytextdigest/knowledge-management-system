"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, CheckCircle2, FileText, Info, Loader2, Mail, X } from "lucide-react";
import { GraphIcon } from "@/components/layout/NavIcons";
import { iconButtonClass, Pill } from "@/components/repository/DocumentParts";
import { documentDepartment } from "@/components/repository/documentDisplay";
import Popover from "@/components/ui/Popover";
import { personStatus, scorePercent } from "@/lib/experts/people.mjs";
import { cn } from "@/lib/utils";

const ROLES = { super_admin: "Super admin", dept_admin: "Department admin", employee: "Member", guest: "Guest" };
const AVATARS = ["bg-primary-600", "bg-violet-600", "bg-teal-700", "bg-amber-700"];
const TOPICS_SHOWN = 8;
const smallButton = "inline-flex h-8 items-center gap-1.5 rounded-md px-[11px] text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const primaryButton = cn(smallButton, "bg-primary-600 font-semibold text-white hover:bg-primary-700");
const plainButton = cn(smallButton, "border border-gray-200 bg-white font-medium text-gray-900 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700");
const linkButton = "rounded text-label font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-primary-300";

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const avatarColor = (id) => AVATARS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATARS.length];

/** A button that asks first: neither confirming nor dismissing can be undone on this page. */
function AskFirst({ trigger, label, question, action, onConfirm, className, disabled }) {
  return (
    <Popover trigger={trigger} label={label} disabled={disabled} className={className} panelClassName="w-72 p-4">
      {(close) => (
        <div className="space-y-3">
          <p className="text-sm text-gray-700 dark:text-gray-200">{question}</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>Cancel</button>
            <button type="button" onClick={() => { close(); onConfirm(); }} className={primaryButton}>{action}</button>
          </div>
        </div>
      )}
    </Popover>
  );
}

function TopicRow({ topic, orgId, person, own, departments, busy, onUpdate }) {
  const department = topic.departmentName
    ? documentDepartment({ department: { id: departments.find((d) => d.name === topic.departmentName)?.id, name: topic.departmentName } }, departments)
    : null;
  const confirmed = topic.source !== "inferred";
  const confirmedBy = topic.source === "admin_confirmed" ? "Confirmed by an admin" : own ? "Confirmed by you" : "Confirmed by this person";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-200 py-[9px] first:border-t-0 dark:border-gray-700">
      <span className="flex min-w-0 flex-1 basis-full items-center gap-3 text-sm font-medium text-gray-900 sm:basis-0 dark:text-gray-100">
        <GraphIcon className="h-3.5 w-3.5 shrink-0 text-primary-600 dark:text-primary-300" />
        {topic.topicScope === "repository" ? (
          <Link href={`/org/${encodeURIComponent(orgId)}/topics/${encodeURIComponent(topic.topicId)}`} title={topic.topic} className="truncate hover:text-primary-600 hover:underline dark:hover:text-primary-300">{topic.topic}</Link>
        ) : (
          <span className="truncate" title={topic.topic}>{topic.topic}</span>
        )}
      </span>
      {topic.projectName ? <Pill tone="gray" className="max-w-40 rounded-[6px] px-[7px]" title={`${topic.projectName} project`}>{topic.projectName}</Pill> : null}
      {department ? <Pill tone={department.tone} className="max-w-40 rounded-[6px] px-[7px]" title={department.name}>{department.name}</Pill> : null}
      <span className="inline-flex w-24 items-center gap-1 whitespace-nowrap text-label text-gray-500 dark:text-gray-400">
        <FileText className="h-[13px] w-[13px]" aria-hidden /> {count(topic.documentCount, "linked doc")}
      </span>
      <span className="ml-auto flex min-w-7 items-center justify-end gap-2 sm:ml-0">
        {topic.confirmAs ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onUpdate(person, [topic], topic.confirmAs)}
            aria-label={own ? `Confirm that you know about ${topic.topic}` : `Confirm as expert on ${topic.topic}`}
            title={own ? "Confirm that you know about this" : "Confirm as expert on this topic"}
            className={cn(iconButtonClass, "rounded-md text-green-700 hover:text-green-700 dark:text-green-300")}
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : confirmed ? (
          <span className="inline-flex h-7 w-7 items-center justify-center text-green-700 dark:text-green-300" title={confirmedBy}>
            <CheckCircle2 className="h-4 w-4" aria-hidden /><span className="sr-only">{confirmedBy}</span>
          </span>
        ) : null}
        {topic.canDismiss ? (
          <AskFirst
            label={`Don't list me for ${topic.topic}`}
            trigger={<X className="h-3.5 w-3.5" aria-hidden />}
            question={`Stop listing you as someone who knows about “${topic.topic}”? You can't add yourself back here.`}
            action="Stop listing me"
            disabled={busy}
            onConfirm={() => onUpdate(person, [topic], "dismissed")}
            className={cn(iconButtonClass, "rounded-md")}
          />
        ) : null}
      </span>
    </li>
  );
}

/** One person: who they are and their score, and the topics they know about. */
export default function ExpertCard({ person, orgId, departments, best, own, busy, onUpdate, onExplain }) {
  const [showAll, setShowAll] = useState(false);
  const name = person.name || person.email;
  const status = personStatus(person.topics);
  const about = [ROLES[person.role], person.departments.join(", ")].filter(Boolean).join(" · ");
  const toConfirm = person.topics.filter((t) => t.confirmAs);
  const topics = showAll ? person.topics : person.topics.slice(0, TOPICS_SHOWN);
  const confirmIcon = busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />;
  const confirm = () => onUpdate(person, toConfirm, toConfirm[0].confirmAs);

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white lg:flex-row dark:border-gray-700 dark:bg-gray-800">
      <div className="flex shrink-0 flex-col items-start gap-4 bg-gray-50 p-5 lg:w-80 dark:bg-gray-900/40">
        <div className="flex w-full items-center gap-3">
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white", avatarColor(person.id))} aria-hidden>
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-section font-semibold text-gray-900 dark:text-gray-100" title={person.email}>
              {name}{own ? <span className="font-normal text-gray-500 dark:text-gray-400"> (you)</span> : null}
            </h2>
            {about ? <p className="truncate text-label text-gray-500 dark:text-gray-400" title={about}>{about}</p> : null}
          </div>
        </div>
        <Pill tone={status.tone} dot={status.dot}>{status.label}</Pill>
        <div className="w-full space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-[5px] text-label font-semibold text-gray-600 dark:text-gray-300">
              Expertise score
              <button type="button" onClick={() => onExplain(person)} aria-label={`Why ${name} has this score`} title="Why this score?" className="rounded-full text-gray-500 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-400">
                <Info className="h-[13px] w-[13px]" aria-hidden />
              </button>
            </span>
            <span className="text-nav font-bold text-primary-600 dark:text-primary-300">{person.score.toFixed(2)}</span>
          </div>
          <span className="block h-1.5 overflow-hidden rounded-full bg-track" title="Compared with the highest score listed" aria-hidden>
            <span className="block h-full rounded-full bg-primary-600 dark:bg-primary-400" style={{ width: `${scorePercent(person.score, best)}%` }} />
          </span>
          <p className="text-xs text-gray-500 dark:text-gray-400">{count(person.topics.length, "topic")} · {count(person.documentCount, "linked doc")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {own ? null : <a href={`mailto:${person.email}`} title={person.email} className={plainButton}><Mail className="h-3.5 w-3.5" aria-hidden /> Email</a>}
          {toConfirm.length > 1 ? (
            <AskFirst
              label="Confirm all"
              trigger={<>{confirmIcon} Confirm all</>}
              question={own
                ? `Confirm that you know about the ${toConfirm.length} unconfirmed topics listed here?`
                : `Confirm ${name} as an expert on ${toConfirm.length} topics listed here? It raises their score for everyone and can't be undone here.`}
              action="Confirm all"
              disabled={busy}
              onConfirm={confirm}
              className={primaryButton}
            />
          ) : toConfirm.length ? (
            <button type="button" disabled={busy} onClick={confirm} className={primaryButton}>
              {confirmIcon} {own ? "Confirm" : "Confirm as SME"}
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-w-0 flex-1 p-5">
        <div className="flex items-center justify-between pb-2">
          <h3 className="text-overline uppercase text-(--overline)">Knows about</h3>
          <button type="button" onClick={() => onExplain(person)} className={linkButton}>Why this score?</button>
        </div>
        <ul>
          {topics.map((topic) => (
            <TopicRow key={topic.topicId} topic={topic} orgId={orgId} person={person} own={own} departments={departments} busy={busy} onUpdate={onUpdate} />
          ))}
        </ul>
        {person.topics.length > TOPICS_SHOWN ? (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={cn(linkButton, "mt-2")}>
            {showAll ? "Show fewer topics" : `Show all ${person.topics.length} topics`}
          </button>
        ) : null}
      </div>
    </li>
  );
}
