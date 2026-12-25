import { BookOpenCheck, Building2, CircleDot, FileText, FolderKanban, Scale, Tag, UserRound } from "lucide-react";

// How each kind of node looks and is called, in the order the page lists them.
export const NODE_TYPES = {
  document: { label: "Document", plural: "Documents", icon: FileText, color: "text-primary-500 dark:text-primary-300" },
  topic: { label: "Topic", plural: "Topics", icon: Tag, color: "text-violet-700 dark:text-violet-300" },
  expert: { label: "Expert", plural: "Experts", icon: UserRound, color: "text-green-700 dark:text-green-300" },
  decision: { label: "Decision", plural: "Decisions", icon: Scale, color: "text-amber-700 dark:text-amber-300" },
  department: { label: "Department", plural: "Departments", icon: Building2, color: "text-primary-600 dark:text-primary-400" },
  project: { label: "Project", plural: "Projects", icon: FolderKanban, color: "text-orange-600 dark:text-orange-300" },
  lesson: { label: "Lesson", plural: "Lessons", icon: BookOpenCheck, color: "text-teal-700 dark:text-teal-300" },
  entity: { label: "Mention", plural: "Mentions", icon: CircleDot, color: "text-gray-500 dark:text-gray-400" },
};
export const nodeType = (type) => NODE_TYPES[type] || NODE_TYPES.entity;

export const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
export const outlineButton =
  "inline-flex h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800";
export const primaryButton =
  "inline-flex h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60";
