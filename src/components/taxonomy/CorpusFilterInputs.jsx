"use client";

// Filters shared by the repository and the knowledge search page. Every
// control is a picker, never a raw ID box. `extended` adds the filters the
// repository already has in RepositoryFilters (department, type, lifecycle,
// dates), for the search page.
const FIELD_CLASS =
  "rounded-md border border-gray-300 bg-white p-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";
const LABEL_CLASS = "flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400";

const SOURCES = [
  ["", "All sources"],
  ["manual", "Uploaded in KMS"],
  ["sharepoint", "SharePoint"],
  ["servicenow", "ServiceNow"],
];
const FILE_TYPES = [
  ["", "All types"],
  ["pdf", "PDF"],
  ["spreadsheet", "Spreadsheet"],
  ["doc", "Word"],
  ["text", "Text"],
  ["slides", "PowerPoint"],
  ["recording", "Recording"],
  ["image", "Image"],
  ["asset", "Written from a template"],
];
const LIFECYCLES = [
  ["", "All lifecycle states"],
  ["published", "Published"],
  ["in_review", "In review"],
  ["archived", "Archived"],
];

function Select({ label, value, options, onChange }) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <select className={FIELD_CLASS} value={value || ""} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

export default function CorpusFilterInputs({ value, onChange, userId = null, departments = [], extended = false }) {
  const set = (key) => (v) => onChange({ ...value, [key]: v });
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      {extended ? (
        <Select label="Department" value={value.departmentId} onChange={set("departmentId")}
          options={[["", "All departments"], ...departments.map((d) => [d.id, d.name])]} />
      ) : null}
      <Select label="Source system" value={value.sourceProvider} onChange={set("sourceProvider")} options={SOURCES} />
      {userId ? (
        <Select label="Owner" value={value.ownerId === userId ? userId : ""} onChange={set("ownerId")}
          options={[["", "Anyone"], [userId, "Owned by me"]]} />
      ) : null}
      {extended ? (
        <>
          <Select label="File type" value={value.fileType} onChange={set("fileType")} options={FILE_TYPES} />
          <Select label="Lifecycle" value={value.lifecycle} onChange={set("lifecycle")} options={LIFECYCLES} />
          <label className={LABEL_CLASS}>
            From
            <input type="date" className={FIELD_CLASS} value={value.dateFrom || ""} onChange={(e) => set("dateFrom")(e.target.value)} />
          </label>
          <label className={LABEL_CLASS}>
            To
            <input type="date" className={FIELD_CLASS} value={value.dateTo || ""} onChange={(e) => set("dateTo")(e.target.value)} />
          </label>
        </>
      ) : null}
    </div>
  );
}
