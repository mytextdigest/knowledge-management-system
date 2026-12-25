"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";

const MAX_HEIGHT = 160;

export default function ChatComposer({ sending, disabled = false, onAsk }) {
  const [text, setText] = useState("");
  const boxRef = useRef(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  const send = () => {
    if (sending || disabled || !text.trim()) return;
    onAsk(text);
    setText("");
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="shrink-0 space-y-2 border-t border-gray-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-gray-700">
      <div className="flex items-end gap-2.5 rounded-[12px] border border-gray-300 bg-white py-2 pl-4 pr-2 focus-within:border-primary-600 focus-within:ring-1 focus-within:ring-primary-600 dark:border-gray-600 dark:bg-gray-900">
        <textarea
          ref={boxRef}
          rows={1}
          value={text}
          aria-label="Your question"
          placeholder="Ask about your organization's knowledge…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
          className="min-w-0 flex-1 resize-none bg-transparent py-2 text-nav text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
        />
        <button
          type="submit"
          disabled={sending || disabled || !text.trim()}
          aria-label={sending ? "Waiting for the answer" : "Send"}
          title="Send"
          className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      <p className="text-pill text-gray-500 dark:text-gray-400">
        <span className="pointer-coarse:hidden">Enter to send · Shift + Enter for a new line · </span>Answers can be wrong, check the sources.
      </p>
    </form>
  );
}
