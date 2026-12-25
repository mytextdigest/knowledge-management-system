"use client";

import { useState } from "react";
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { Select } from "@/components/repository/RepositoryFilters";
import { explainExpertiseScore } from "@/lib/expertiseScoringPolicy.mjs";

const SOURCE_LABELS = {
  inferred: "Algorithmically suggested, not yet reviewed by anyone",
  self_confirmed: "Confirmed by this person",
  admin_confirmed: "Confirmed by an admin",
  dismissed: "Dismissed",
};

function formatSignalAmount(item) {
  if (item.isContinuous) {
    const minutes = item.count;
    if (minutes < 1) return `${Math.round(minutes * 60)} seconds of focused reading`;
    return `${minutes % 1 === 0 ? minutes : minutes.toFixed(1)} minutes of focused reading`;
  }
  return `${item.label}: ${item.count}`;
}

function formatAge(lastSignalAt) {
  if (!lastSignalAt) return "no recorded activity";
  const days = Math.max(0, Math.floor((Date.now() - new Date(lastSignalAt).getTime()) / 86400000));
  if (days === 0) return "today";
  if (days === 1) return "1 day ago";
  if (days < 90) return `${days} days ago`;
  const months = Math.round(days / 30);
  return `about ${months} month${months === 1 ? "" : "s"} ago`;
}

const strong = "font-medium text-gray-900 dark:text-gray-100";

/** Why a person has their score, one topic at a time (their best topic first). */
export default function ExpertScoreModal({ person, onClose }) {
  const [topicId, setTopicId] = useState(null);
  if (!person) return null;
  const topic = person.topics.find((t) => t.topicId === topicId) || person.topics[0];
  const explanation = explainExpertiseScore(topic.signals, Date.now());
  const decayPct = Math.round(explanation.decayWeight * 100);
  const hasHumanOverride = topic.source === "self_confirmed" || topic.source === "admin_confirmed";
  const place = topic.projectName ? `${topic.projectName} project` : topic.departmentName;

  return (
    <Modal isOpen onClose={onClose} className="max-h-[90vh] overflow-y-auto">
      <ModalHeader>
        <ModalTitle className="truncate pr-10">{person.name || person.email}</ModalTitle>
        <ModalDescription>
          {person.topics.length > 1
            ? "Each topic has its own score. The highest is the one shown on their card."
            : [topic.topic, place].filter(Boolean).join(" · ")}
        </ModalDescription>
      </ModalHeader>
      <ModalContent className="space-y-5">
        {person.topics.length > 1 ? (
          <Select
            label="Topic"
            value={topic.topicId}
            onChange={setTopicId}
            options={person.topics.map((t) => [t.topicId, `${t.topic} (${t.score.toFixed(2)})`])}
            className="w-full"
          />
        ) : null}

        <div className="rounded-lg bg-primary-50 p-4 dark:bg-primary-900/40">
          <p className="text-stat font-bold text-primary-600 dark:text-primary-300">{topic.score.toFixed(2)}</p>
          <p className="text-label text-gray-600 dark:text-gray-300">{SOURCE_LABELS[topic.source] || topic.source}</p>
        </div>

        <div>
          <h3 className="text-section font-semibold text-gray-900 dark:text-gray-100">What it comes from</h3>
          {explanation.breakdown.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              {hasHumanOverride
                ? "This score was set by a confirmation, not by recorded activity."
                : "No recorded activity yet."}
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm text-gray-700 dark:text-gray-300">
              {explanation.breakdown.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-3">
                  <span>{formatSignalAmount(item)}</span>
                  <span className={`shrink-0 ${strong}`}>
                    +{item.contribution.toFixed(2)}{item.isCapped ? " (maximum)" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
          <p>
            Calculated now: <span className={strong}>{explanation.rawScore.toFixed(2)}</span> from activity, last active{" "}
            {formatAge(explanation.lastSignalAt)} ({decayPct}% strength left) ={" "}
            <span className={strong}>{explanation.finalScore.toFixed(2)}</span>.
          </p>
          <p className="mt-1">
            {hasHumanOverride
              ? "The score above can be higher: a confirmed expert's score never goes down, while activity counts for less over time."
              : "The score above can differ slightly: it is recalculated from time to time, and activity counts for less as it gets older."}
          </p>
        </div>
      </ModalContent>
    </Modal>
  );
}
