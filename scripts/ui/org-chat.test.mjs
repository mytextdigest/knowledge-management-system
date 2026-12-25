import assert from "node:assert/strict";
import test from "node:test";
import { conversationAge, conversationText, countSources, disagreements, groupConversations } from "../../src/lib/orgChat.mjs";

const now = new Date(2026, 11, 16, 15, 0);
const at = (...a) => new Date(...a).toISOString();

test("ages as in the design: 2m, 1h, Tue, 5 Dec", () => {
  assert.equal(conversationAge(now, now), "now");
  assert.equal(conversationAge(at(2026, 11, 16, 14, 58), now), "2m");
  assert.equal(conversationAge(at(2026, 11, 16, 13, 30), now), "1h");
  assert.equal(conversationAge(at(2026, 11, 15, 23, 59), now), "Tue");
  assert.equal(conversationAge(at(2026, 11, 5, 9), now), "5 Dec");
  assert.equal(conversationAge(at(2025, 11, 5, 9), now), "5 Dec 2025");
  assert.equal(conversationAge("nonsense", now), "");
});

test("conversations are grouped by last use and found by name", () => {
  const list = [
    { id: "a", preview: "Rotor cable clamps", lastMessageAt: at(2026, 11, 16, 0, 1) },
    { id: "b", preview: "Leave policy", lastMessageAt: at(2026, 11, 15, 23, 59) },
  ];
  const ids = (q) => groupConversations(list, q, now).map(([name, g]) => `${name}:${g.map((c) => c.id)}`);
  assert.deepEqual(ids(""), ["Today:a", "Earlier:b"]);
  assert.deepEqual(ids(" LEAVE "), ["Earlier:b"]);
  assert.deepEqual(ids("zzz"), []);
});

const message = {
  role: "assistant",
  content: "Replace it.",
  sources: [
    { type: "decision", documentId: "d2", statement: "Use steel" },
    { documentId: "d1", filename: "SOP.pdf", locator: "slide 4" },
    { documentId: "d2", filename: "Deck.pptx", department: "Engineering" },
    { unavailable: true },
  ],
  explanation: { sources: [{ documentId: "d2", lastUpdated: "2026-01-01" }], conflicts: [{ documentIds: ["d2", "d1"], summary: "Different torque" }, { documentIds: ["d1", "gone"], summary: "x" }] },
};

test("a disagreement names two documents the reader can see, by their numbers", () => {
  const [conflict, ...rest] = disagreements(message);
  assert.equal(rest.length, 0);
  assert.deepEqual(conflict.pair.map((p) => [p.number, p.source.filename]), [[2, "SOP.pdf"], [3, "Deck.pptx"]]);
  assert.equal(conflict.pair[1].info.lastUpdated, "2026-01-01");
  assert.deepEqual(disagreements({ sources: [], explanation: null }), []);
});

test("sources are counted once, and never the ones no longer available", () => {
  assert.equal(countSources([message, message, { role: "user" }]), 3);
});

test("the copied conversation keeps the numbers and leaves out hidden sources", () => {
  const text = conversationText("Clamps", [{ role: "user", content: "What now?" }, message]);
  assert.equal(text, "Clamps\n\nQuestion: What now?\n\nAnswer: Replace it.\n\nSources:\n1. Use steel (Decision)\n2. SOP.pdf (slide 4)\n3. Deck.pptx (Engineering)");
});
