"use client";

import { useState } from "react";
import { Loader2, MessageSquare, MoreVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Field, fieldClass } from "@/components/decisions/LogDecisionModal";
import { primaryButton } from "@/components/knowledge-graph/graphNodes";
import { Button } from "@/components/ui/Button";
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import Popover, { menuItemClass } from "@/components/ui/Popover";
import { conversationAge, groupConversations } from "@/lib/orgChat.mjs";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Rename or delete; `onChoose("rename" | "delete")`. */
export function ConversationMenu({ title, className, onChoose }) {
  return (
    <Popover role="menu" label={`More actions for ${title}`} title="More actions" className={className} panelClassName="min-w-40 py-1" trigger={<MoreVertical className="h-4 w-4" aria-hidden />}>
      {(close) => (
        <>
          <button type="button" className={menuItemClass} onClick={() => { close(); onChoose("rename"); }}><Pencil className="h-4 w-4 text-gray-500" aria-hidden /> Rename</button>
          <button type="button" className={cn(menuItemClass, "text-red-600 dark:text-red-300")} onClick={() => { close(); onChoose("delete"); }}><Trash2 className="h-4 w-4" aria-hidden /> Delete</button>
        </>
      )}
    </Popover>
  );
}

function ConversationForm({ action, conversation, onSave, onClose }) {
  const [title, setTitle] = useState(conversation.preview);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const renaming = action === "rename";

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(title.trim());
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <ModalHeader>
        <ModalTitle className="pr-10">{renaming ? "Rename conversation" : "Delete this conversation?"}</ModalTitle>
        {renaming ? null : <ModalDescription className="break-words">“{conversation.preview}” and its answers will be removed for good.</ModalDescription>}
      </ModalHeader>
      <ModalContent className="space-y-4">
        {renaming ? <Field label="Name"><input autoFocus value={title} maxLength={200} disabled={saving} onChange={(e) => setTitle(e.target.value)} className={fieldClass} /></Field> : null}
        {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant={renaming ? "default" : "destructive"} disabled={saving || (renaming && !title.trim())}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}{renaming ? "Save" : "Delete"}
          </Button>
        </div>
      </ModalContent>
    </form>
  );
}

/** `target`: { action, conversation }, or null when closed. */
export function ConversationDialog({ target, onSave, onClose }) {
  return (
    <Modal isOpen={Boolean(target)} onClose={onClose} size="sm">
      {target ? <ConversationForm key={target.conversation.id + target.action} {...target} onSave={onSave} onClose={onClose} /> : null}
    </Modal>
  );
}

function Row({ conversation, active, onOpen, onChoose }) {
  return (
    <li
      className={cn(
        "group relative flex items-center rounded-md",
        active ? "bg-primary-50 dark:bg-primary-900/40" : "hover:bg-gray-50 dark:hover:bg-gray-700/60",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={active ? "true" : undefined}
        title={conversation.preview}
        className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-[9px] pl-2.5 pr-9 text-left text-sm", focusRing, active ? "font-semibold text-primary-600 dark:text-primary-300" : "text-gray-800 dark:text-gray-200")}
      >
        <MessageSquare className={cn("h-[15px] w-[15px] shrink-0", active ? "" : "text-gray-500 dark:text-gray-400")} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{conversation.preview}</span>
      </button>
      <span className="pointer-events-none absolute right-2.5 text-pill text-gray-500 group-focus-within:opacity-0 group-hover:opacity-0 pointer-coarse:hidden dark:text-gray-400">{conversationAge(conversation.lastMessageAt)}</span>
      <ConversationMenu
        title={conversation.preview}
        onChoose={onChoose}
        className={cn("absolute right-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 opacity-0 hover:bg-gray-200 hover:text-gray-900 focus-visible:opacity-100 aria-expanded:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 dark:hover:bg-gray-600 dark:hover:text-gray-100", focusRing)}
      />
    </li>
  );
}

export default function ConversationList({ conversations, failed, activeId, onNew, onOpen, onChoose, onRetry }) {
  const [query, setQuery] = useState("");
  const groups = groupConversations(conversations || [], query);
  const note = "px-2.5 py-2 text-label text-gray-500 dark:text-gray-400";
  return (
    <>
      <button type="button" onClick={onNew} className={cn(primaryButton, "w-full shrink-0")}><Plus className="h-4 w-4" aria-hidden /> New conversation</button>
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" aria-hidden />
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search conversations"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={cn("h-9 w-full rounded-md border border-gray-300 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100", focusRing)}
        />
      </div>
      <nav aria-label="Conversations" className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1 [scrollbar-width:thin]">
        {failed ? (
          <p role="alert" className={note}>Couldn&apos;t load your conversations. <button type="button" onClick={onRetry} className={cn("font-semibold text-primary-600 hover:underline dark:text-primary-300", focusRing)}>Try again</button></p>
        ) : null}
        {!conversations && !failed ? (
          <div role="status" aria-label="Loading conversations" className="animate-pulse space-y-2.5 px-2.5 pt-2 motion-reduce:animate-none">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-5 rounded bg-gray-100 dark:bg-gray-700" />)}
          </div>
        ) : null}
        {conversations && !groups.length ? <p className={note}>{query.trim() ? "No conversation has that name." : "No conversations yet."}</p> : null}
        {groups.map(([name, list]) => (
          <section key={name} aria-label={name}>
            <h3 className="px-2.5 pb-1.5 pt-1 text-overline uppercase text-(--overline)">{name}</h3>
            <ul className="space-y-0.5">
              {list.map((c) => <Row key={c.id} conversation={c} active={c.id === activeId} onOpen={() => onOpen(c.id)} onChoose={(action) => onChoose({ action, conversation: c })} />)}
            </ul>
          </section>
        ))}
      </nav>
    </>
  );
}
