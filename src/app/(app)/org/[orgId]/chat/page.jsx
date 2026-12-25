"use client";

import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { AlertTriangle, History, MessageSquare, Share2, X } from "lucide-react";
import Layout from "@/components/layout/Layout";
import ChatComposer from "@/components/org-chat/ChatComposer";
import { Answer, Question } from "@/components/org-chat/ChatMessages";
import ConversationList, { ConversationDialog, ConversationMenu } from "@/components/org-chat/ConversationList";
import { CompareDialog, SourceDialog } from "@/components/org-chat/SourceDialogs";
import { useOrgChat } from "@/components/org-chat/useOrgChat";
import { iconButtonClass } from "@/components/repository/DocumentParts";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { conversationText, countSources } from "@/lib/orgChat.mjs";
import { cn } from "@/lib/utils";

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
const headerButton = cn(iconButtonClass, "h-8 w-8 rounded-md");

function Welcome() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300"><MessageSquare className="h-6 w-6" aria-hidden /></span>
      <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">What would you like to know?</h3>
      <p className="max-w-[440px] text-sm text-gray-500 dark:text-gray-400">Ask in your own words. Each answer shows the documents, decisions and lessons it came from, and how far to trust it.</p>
    </div>
  );
}

function Opening() {
  return (
    <div role="status" aria-label="Opening the conversation" className="animate-pulse space-y-6 motion-reduce:animate-none">
      <div className="ml-auto h-11 w-1/2 rounded-xl bg-gray-200/70 dark:bg-gray-700" />
      <div className="h-36 max-w-[780px] rounded-xl bg-gray-200/70 dark:bg-gray-700" />
    </div>
  );
}

function OrgChat({ orgId }) {
  const toast = useToast();
  const { data: session } = useSession();
  const chat = useOrgChat(orgId);
  const { conversations, conversationId, messages, opening, sending, failure } = chat;
  const [listOpen, setListOpen] = useState(false); // on narrow screens
  const [target, setTarget] = useState(null); // conversation to rename or delete
  const [source, setSource] = useState(null);
  const [conflict, setConflict] = useState(null);

  const conversation = conversations?.find((c) => c.id === conversationId) || null;
  const title = conversation?.preview || (conversationId ? "Conversation" : "New conversation");
  const cited = countSources(messages);
  const newestAnswer = messages.findLast((m) => m.role === "assistant")?.key;
  const initial = (session?.user?.name || session?.user?.email || "?").trim().charAt(0).toUpperCase();

  // Follow the answer as it is written, unless the person scrolled up to read.
  const scroller = useRef(null);
  const following = useRef(true);
  useLayoutEffect(() => { following.current = true; }, [conversationId]);
  useLayoutEffect(() => {
    if (following.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [messages, failure, opening]);

  useEffect(() => {
    if (!listOpen) return;
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) setListOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [listOpen]);

  const ask = (text) => {
    following.current = true;
    chat.ask(text);
  };
  const copy = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(done);
    } catch {
      toast.error("Couldn’t copy. Your browser may be blocking it.");
    }
  };
  const save = async (name) => {
    const { action, conversation: c } = target;
    if (action === "rename") await chat.rename(c.id, name);
    else await chat.remove(c.id);
    setTarget(null);
    toast.success(action === "rename" ? "Conversation renamed." : "Conversation deleted.");
  };

  return (
    <Layout orgId={orgId} fixedHeight className="h-dvh">
      <div className="shrink-0 pb-4 pl-12 lg:pb-5 lg:pl-0">
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl dark:text-gray-100">Chat with Organization</h1>
        <p className="mt-1 hidden text-sm text-gray-500 sm:block dark:text-gray-400">Ask questions across your organization&apos;s knowledge repository.</p>
      </div>

      <div className="@container min-h-0 flex-1">
        <div className="relative flex h-full gap-4">
          {listOpen ? <div className="absolute inset-0 z-10 rounded-xl bg-black/40 @3xl:hidden" aria-hidden onClick={() => setListOpen(false)} /> : null}
          <aside
            id="conversation-list"
            className={cn(panel, "absolute inset-y-0 left-0 z-20 w-[300px] max-w-[88%] shrink-0 flex-col gap-2.5 p-3.5 @3xl:static @3xl:flex", listOpen ? "flex shadow-large @3xl:shadow-none" : "hidden")}
          >
            <ConversationList
              conversations={conversations}
              failed={chat.listFailed}
              activeId={conversationId}
              onNew={() => { chat.startNew(); setListOpen(false); }}
              onOpen={(id) => { if (id !== conversationId) chat.open(id); setListOpen(false); }}
              onChoose={setTarget}
              onRetry={chat.loadConversations}
            />
          </aside>

          <section aria-label="Conversation" className={cn(panel, "flex min-w-0 flex-1 flex-col overflow-hidden")}>
            <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-gray-700">
              <button type="button" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen} aria-controls="conversation-list" aria-label="Your conversations" title="Your conversations" className={cn(headerButton, "mr-1 @3xl:hidden")}>
                {listOpen ? <X className="h-4 w-4" aria-hidden /> : <History className="h-4 w-4" aria-hidden />}
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-section font-semibold text-gray-900 dark:text-gray-100" title={title}>{title}</h2>
                <p className="mt-0.5 truncate text-label text-gray-500 dark:text-gray-400">
                  Answers cite only documents you can access{cited ? ` · ${cited} ${cited === 1 ? "source" : "sources"} used` : ""}
                </p>
              </div>
              {messages.some((m) => m.content) ? (
                <button type="button" disabled={sending} onClick={() => copy(conversationText(title, messages), "Conversation copied. Paste it where you want to share it.")} aria-label="Copy conversation to share" title="Copy conversation to share" className={headerButton}>
                  <Share2 className="h-[15px] w-[15px]" aria-hidden />
                </button>
              ) : null}
              {conversation ? <ConversationMenu title={title} className={headerButton} onChoose={(action) => setTarget({ action, conversation })} /> : null}
            </div>

            <div
              ref={scroller}
              onScroll={(e) => { const box = e.currentTarget; following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80; }}
              className="min-h-0 flex-1 space-y-[22px] overflow-y-auto bg-gray-50/60 p-4 sm:p-6 dark:bg-gray-900/40"
            >
              {opening ? <Opening /> : !messages.length && !failure ? <Welcome /> : null}
              {messages.map((m) =>
                m.role === "user" ? (
                  <Question key={m.key} message={m} initial={initial} />
                ) : (
                  <Answer
                    key={m.key}
                    message={m}
                    orgId={orgId}
                    experts={m.key === newestAnswer ? chat.experts : []}
                    onAsk={ask}
                    onCopy={() => copy(document.getElementById(`text-${m.key}`)?.innerText || m.content, "Answer copied.")}
                    onFeedback={(feedback, reason) => chat.rate(m, feedback, reason).catch((err) => toast.error(err.message))}
                    onReportGap={() => chat.reportGap(m)}
                    onOpenSource={(s) => { chat.recordCitationClick(m, s); setSource(s); }}
                    onCompare={setConflict}
                  />
                ),
              )}
              {failure ? (
                <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{failure.message}</span>
                  {failure.question || failure.openId ? (
                    <button type="button" onClick={() => (failure.question ? ask(failure.question) : chat.open(failure.openId))} className="font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Try again</button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <p role="status" className="sr-only">{sending ? "Writing the answer" : newestAnswer ? "Answer ready" : ""}</p>
            <ChatComposer sending={sending} disabled={opening} onAsk={ask} />
          </section>
        </div>
      </div>

      <ConversationDialog target={target} onSave={save} onClose={() => setTarget(null)} />
      <SourceDialog source={source} onClose={() => setSource(null)} />
      <CompareDialog conflict={conflict} onClose={() => setConflict(null)} />
    </Layout>
  );
}

export default function OrgChatPage({ params }) {
  const { orgId } = use(params);
  return <ToastProvider><OrgChat key={orgId} orgId={orgId} /></ToastProvider>;
}
