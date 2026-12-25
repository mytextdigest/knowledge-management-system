"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isDocumentSource } from "@/lib/orgChat.mjs";

const KEY_MISSING = "This organization has no OpenAI API key configured. Ask a super admin to set one in Settings.";

/** Reads the answer's event stream. Resolves to true once the server said it was done or failed. */
async function streamAnswer(url, body, on) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    on.error(data.error);
    return true;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let ended = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return ended;
    buffer += decoder.decode(value, { stream: true });
    let end;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const lines = buffer.slice(0, end).split("\n");
      buffer = buffer.slice(end + 2);
      const event = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
      let data;
      try {
        data = JSON.parse(lines.filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join(""));
      } catch {
        continue;
      }
      if (event === "done" || event === "error") ended = true;
      on[event]?.(data);
    }
  }
}

const saved = (m) => ({ ...m, key: m.id, sources: m.sources || [], feedbackReason: m.explanation?.feedbackReason || null });

/** The conversations of the signed-in person, the open one, and asking in it. */
export function useOrgChat(orgId) {
  const api = `/api/org/${encodeURIComponent(orgId)}`;
  const path = `/org/${orgId}/chat`;
  const [conversations, setConversations] = useState(null);
  const [listFailed, setListFailed] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [opening, setOpening] = useState(true);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState(null); // { message, question?, openId? }
  const [experts, setExperts] = useState([]);

  // An answer keeps being written after the person opens another conversation
  // (stopping it would lose it); `view` tells its events from the open one's.
  const view = useRef(0);
  const openId = useRef(null);
  const answering = useRef(new Set());

  const show = useCallback((id) => {
    openId.current = id;
    setConversationId(id);
    if (window.location.pathname === path) window.history.replaceState(window.history.state, "", id ? `${path}?c=${encodeURIComponent(id)}` : path);
  }, [path]);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch(`${api}/chat`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.conversations)) throw new Error();
      setConversations(data.conversations);
      setListFailed(false);
    } catch {
      setListFailed(true);
    }
  }, [api]);

  const startNew = useCallback(() => {
    view.current += 1;
    show(null);
    setMessages([]);
    setExperts([]);
    setFailure(null);
    setOpening(false);
    setSending(false);
  }, [show]);

  const open = useCallback(async (id) => {
    const mine = ++view.current;
    show(id);
    setMessages([]);
    setExperts([]);
    setFailure(null);
    setOpening(true);
    setSending(false);
    try {
      const res = await fetch(`${api}/chat/${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (view.current !== mine) return;
      if (res.status === 404) {
        startNew();
        setFailure({ message: "That conversation isn’t available. It may have been deleted, or it belongs to someone else." });
        return;
      }
      if (!res.ok) throw new Error();
      const waiting = answering.current.has(id);
      setMessages([...(data.messages || []).map(saved), ...(waiting ? [{ id: "waiting", key: "waiting", role: "assistant", content: "", sources: [], streaming: true }] : [])]);
      setSending(waiting);
    } catch {
      if (view.current === mine) setFailure({ message: "Couldn’t open this conversation.", openId: id });
    } finally {
      if (view.current === mine) setOpening(false);
    }
  }, [api, show, startNew]);

  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const id = new URLSearchParams(window.location.search).get("c");
      if (id) open(id);
      else startNew();
    };
    restore();
    loadConversations();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [path, open, startNew, loadConversations]);

  const ask = async (text) => {
    const question = String(text || "").trim();
    if (!question || sending) return;
    const mine = view.current;
    const live = () => view.current === mine;
    const startedIn = conversationId;
    let activeId = conversationId;
    const key = `answer-${Date.now()}`;
    const patch = (change) => { if (live()) setMessages((list) => list.map((m) => (m.key === key ? { ...m, ...(typeof change === "function" ? change(m) : change) } : m))); };
    const finish = () => {
      answering.current.delete(activeId);
      if (live()) setSending(false);
      else if (activeId && openId.current === activeId) open(activeId); // they came back to it meanwhile
      loadConversations();
    };

    setFailure(null);
    setExperts([]);
    setSending(true);
    if (activeId) answering.current.add(activeId);
    setMessages((list) => [
      // Asking again after a failure replaces the question that got no answer.
      ...(failure?.question === question ? list.filter((m) => m.key !== failure.key) : list),
      { id: `question-${key}`, key: `question-${key}`, role: "user", content: question },
      { id: key, key, role: "assistant", content: "", sources: [], confidence: null, confidenceScore: null, explanation: null, streaming: true },
    ]);
    fetch(`${api}/context/experts?q=${encodeURIComponent(question)}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => { if (live() && Array.isArray(data.experts)) setExperts(data.experts.filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i).slice(0, 3)); })
      .catch(() => {});

    const fail = (message) => {
      if (!live()) return;
      setMessages((list) => list.filter((m) => m.key !== key));
      setFailure({ message, question, key: `question-${key}` });
    };
    try {
      const ended = await streamAnswer(`${api}/chat`, { question, conversationId, scope: "organization", departmentId: null }, {
        meta: ({ conversationId: id, sources, confidence, confidenceScore, explanation, searchEventId }) => {
          activeId = id;
          answering.current.add(id);
          if (live()) show(id);
          if (!startedIn) loadConversations();
          patch({ sources: sources || [], confidence, confidenceScore, explanation, searchEventId });
        },
        token: ({ text: more }) => patch((m) => ({ content: m.content + more })),
        suggestions: ({ suggestions }) => patch({ suggestions }),
        title: ({ title }) => setConversations((list) => list?.map((c) => (c.id === activeId ? { ...c, title, preview: title } : c)) ?? list),
        done: ({ messageId } = {}) => patch((m) => ({ id: messageId || m.id, streaming: false, feedback: null, feedbackReason: null })),
        error: (data) => {
          const message = typeof data === "string" ? data : data?.message;
          fail(message === "ORG_OPENAI_KEY_MISSING" ? KEY_MISSING : message || "Couldn’t get an answer.");
        },
      });
      if (!ended) fail("The connection was lost before the answer was finished.");
    } catch {
      fail("Couldn’t reach KMS. Check your connection and try again.");
    } finally {
      finish();
    }
  };

  const rename = async (id, title) => {
    const res = await fetch(`${api}/chat/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) });
    if (!res.ok) throw new Error("Couldn’t rename the conversation.");
    setConversations((list) => list?.map((c) => (c.id === id ? { ...c, title, preview: title } : c)) ?? list);
  };

  const remove = async (id) => {
    const res = await fetch(`${api}/chat/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error("Couldn’t delete the conversation.");
    setConversations((list) => list?.filter((c) => c.id !== id) ?? list);
    if (openId.current === id) startNew();
  };

  const patchMessage = (id, change) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));

  // E10.4: Helpful / Not helpful, with an optional reason. Throws when it isn't saved.
  const rate = async (message, feedback, reason = null) => {
    const next = { feedback, feedbackReason: feedback === "down" ? reason : null };
    patchMessage(message.id, next);
    try {
      const res = await fetch(`${api}/chat/${conversationId}/message/${message.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback: next.feedback, reason: next.feedbackReason }),
      });
      if (!res.ok) throw new Error();
    } catch {
      patchMessage(message.id, { feedback: message.feedback || null, feedbackReason: message.feedbackReason || null });
      throw new Error("Couldn’t save your rating. Please try again.");
    }
  };

  // E10.3: "Report a knowledge gap" from a Low answer.
  const reportGap = async (message) => {
    patchMessage(message.id, { gapState: "busy" });
    const ok = await fetch(`${api}/chat/${conversationId}/message/${message.id}/gap`, { method: "POST" }).then((r) => r.ok, () => false);
    patchMessage(message.id, { gapState: ok ? "done" : "error" });
  };

  // E29/E30: a citation opened from an answer counts as a click on that
  // question's results, ranked among the answer's document citations.
  const recordCitationClick = (message, source) => {
    if (!message.searchEventId || !isDocumentSource(source)) return;
    const rank = message.sources.filter(isDocumentSource).indexOf(source) + 1;
    if (rank < 1) return;
    fetch(`${api}/search/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        searchEventId: message.searchEventId,
        documentId: source.documentId,
        rank,
        ...(source.locator ? { chunkRef: { locator: String(source.locator).slice(0, 100) } } : {}),
      }),
    }).catch(() => {});
  };

  return {
    conversations, listFailed, conversationId, messages, opening, sending, failure, experts,
    loadConversations, open, startNew, ask, rename, remove, rate, reportGap, recordCitationClick,
  };
}
