// Org Chat: how conversations, sources and disagreements are listed on the page.

const MINUTE = 60_000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "now", "2m", "1h" today; "Tue" this past week; then "5 Dec", with the year once it isn't this one. */
export function conversationAge(value, now = new Date()) {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "";
  const minutes = Math.max(0, Math.floor((now - at) / MINUTE));
  if (startOfDay(at) >= startOfDay(now)) return minutes < 1 ? "now" : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h`;
  const days = Math.round((startOfDay(now) - startOfDay(at)) / (24 * 60 * MINUTE));
  if (days < 7) return at.toLocaleDateString("en-GB", { weekday: "short" });
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

/** [["Today", […]], ["Earlier", […]]], without empty groups; `query` matches the title. */
export function groupConversations(conversations, query = "", now = new Date()) {
  const wanted = query.trim().toLowerCase();
  const found = conversations.filter((c) => c.preview.toLowerCase().includes(wanted));
  const isToday = (c) => startOfDay(new Date(c.lastMessageAt)) >= startOfDay(now);
  return [["Today", found.filter(isToday)], ["Earlier", found.filter((c) => !isToday(c))]].filter(([, list]) => list.length);
}

export const isDocumentSource = (s) => Boolean(s?.documentId) && s.type !== "decision" && s.type !== "lesson";

/** What a source is called, and the detail after it ("slide 4", or its department). */
export function sourceParts(s) {
  if (s.type === "decision") return { name: s.statement || "Decision", detail: "Decision" };
  if (s.type === "lesson") return { name: s.topic || s.whatHappened || "Lesson", detail: "Lesson learned" };
  return { name: (s.locator && s.recording?.filename) || s.filename || "Source document", detail: s.locator || s.department || s.project || "" };
}

/** How many different sources the answers in a conversation cite. */
export function countSources(messages) {
  const seen = new Set();
  for (const s of messages.flatMap((m) => m.sources || []))
    if (!s.unavailable) seen.add(s.type === "lesson" ? `lesson:${s.lessonId}` : s.type === "decision" ? `decision:${s.statement}` : s.documentId || s.filename);
  return seen.size;
}

/** The answer's disagreements, each with its two cited sources and their numbers on the page. */
export function disagreements({ sources = [], explanation }) {
  return (explanation?.conflicts || []).flatMap(({ documentIds = [], summary }) => {
    const pair = documentIds.map((id) => {
      const index = sources.findIndex((s) => isDocumentSource(s) && s.documentId === id);
      if (index < 0) return null;
      return { number: index + 1, source: sources[index], info: explanation.sources?.find((s) => s.documentId === id) || null };
    });
    return pair.length === 2 && pair.every(Boolean) ? [{ summary: summary || "", pair: pair.sort((a, b) => a.number - b.number) }] : [];
  });
}

/** The conversation as text to paste elsewhere. */
export function conversationText(title, messages) {
  const blocks = messages.filter((m) => m.content).map((m) => {
    const cited = (m.sources || []).flatMap((s, i) => {
      if (s.unavailable) return [];
      const { name, detail } = sourceParts(s);
      return [`${i + 1}. ${name}${detail ? ` (${detail})` : ""}`];
    });
    return `${m.role === "user" ? "Question" : "Answer"}: ${m.content}${cited.length ? `\n\nSources:\n${cited.join("\n")}` : ""}`;
  });
  return [title, ...blocks].filter(Boolean).join("\n\n");
}
