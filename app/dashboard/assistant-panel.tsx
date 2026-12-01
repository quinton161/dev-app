"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Send, Sparkles, X } from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { cn } from "@/src/components/uhms/cn";

type ChatMessage = { role: "user" | "assistant"; text: string };

const SUGGESTIONS: Record<UserRole, string[]> = {
  [UserRole.SUPER_ADMIN]: [
    "What can I do from the academic analytics page?",
    "How do I review a curriculum submission?",
    "Where do I see a cohort's academic overview?",
  ],
  [UserRole.ADMIN]: [
    "What can I do from the academic analytics page?",
    "How do I add a new cohort?",
    "Where do I approve a teaching plan?",
  ],
  [UserRole.ACADEMIC_COORDINATOR]: [
    "How do I review a teaching plan?",
    "What does the academic overview show?",
    "How do I check a cohort's progress?",
  ],
  [UserRole.INSTRUCTOR]: [
    "How does the lesson plan upload work?",
    "What should a good weekly teaching plan contain?",
    "How do I record feedback for a student?",
  ],
  [UserRole.STUDENT]: [
    "How do I find my assignments?",
    "What does the progress page track?",
    "Where do I see feedback on my projects?",
  ],
};

const GREETINGS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]:
    "Ask me how any part of the institution dashboard works.",
  [UserRole.ADMIN]: "Ask me how any part of the admin dashboard works.",
  [UserRole.ACADEMIC_COORDINATOR]:
    "Ask me about curriculum, teaching plans and cohort oversight.",
  [UserRole.INSTRUCTOR]:
    "Ask me about lesson plans, your cohorts, marking and reports.",
  [UserRole.STUDENT]:
    "Ask me about your curriculum, assignments, projects and progress.",
};

export default function AssistantPanel({
  role,
  userName,
}: {
  role: UserRole;
  userName: string;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestions = SUGGESTIONS[role];
  const firstName = userName.split(" ")[0] || "there";

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || sending) {
      return;
    }

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", text: question },
    ];
    setMessages(nextMessages);
    setInput("");
    setError("");
    setSending(true);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.slice(-12).map((message) => ({
            role: message.role,
            text: message.text,
          })),
        }),
      });
      const data: { reply?: string; message?: string } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || !data.reply) {
        setError(data.message ?? "The assistant could not answer. Please retry.");
        return;
      }

      setMessages((current) => [
        ...current,
        { role: "assistant", text: data.reply as string },
      ]);
    } catch {
      setError("The assistant is unreachable. Check your connection and retry.");
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(input);
  }

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="assistant-panel"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass-panel glass-sheen fixed right-3 bottom-3 z-50 flex h-[min(32rem,calc(100vh-6rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl sm:right-6 sm:bottom-6"
            role="dialog"
            aria-label="UHMS assistant"
          >
            <div className="flex items-center gap-3 border-b border-white/55 px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-white shadow-[0_14px_26px_-16px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.4)]">
                <Sparkles size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  UHMS assistant
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {GREETINGS[role]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="press ml-auto rounded-xl border border-white/60 bg-white/40 p-1.5 text-slate-600 transition hover:bg-white/70"
              >
                <X size={16} />
              </button>
            </div>

            <div
              ref={listRef}
              className="uhms-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4"
              aria-live="polite"
            >
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-sm leading-6 text-slate-600">
                    Hi {firstName}. {GREETINGS[role]}
                  </p>
                  <div className="space-y-2">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => void send(suggestion)}
                        className="block w-full rounded-2xl border border-white/70 bg-white/55 px-3 py-2 text-left text-xs leading-5 text-slate-700 transition hover:bg-white/85"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 whitespace-pre-wrap",
                      message.role === "user"
                        ? "ml-auto bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-white shadow-[0_12px_24px_-18px_rgba(29,78,216,0.95)]"
                        : "border border-white/70 bg-white/70 text-slate-800",
                    )}
                  >
                    {message.text}
                  </div>
                ))
              )}

              {sending ? (
                <div
                  className="flex w-fit items-center gap-2 rounded-2xl border border-white/70 bg-white/70 px-3.5 py-2.5 text-sm text-slate-600"
                  role="status"
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/70 border-t-uhms-blue"
                  />
                  Thinking…
                </div>
              ) : null}

              {error ? (
                <p className="rounded-2xl bg-rose-500/10 px-3.5 py-2.5 text-xs leading-5 text-rose-700">
                  {error}
                </p>
              ) : null}
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-white/55 px-3 py-3"
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={2000}
                placeholder="Ask about this dashboard…"
                aria-label="Message the assistant"
                className="min-w-0 flex-1 rounded-2xl border border-white/70 bg-white/60 px-3.5 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-uhms-blue/50 focus:bg-white/90 focus:ring-4 focus:ring-blue-500/15"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-white transition disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send size={16} />
              </button>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open the UHMS assistant"
          className="glass-panel press fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-slate-800 shadow-[0_18px_34px_-20px_rgba(29,78,216,0.75)] transition hover:text-uhms-blue sm:right-6 sm:bottom-6"
        >
          <Sparkles size={17} className="text-uhms-blue" aria-hidden="true" />
          Ask AI
        </button>
      ) : null}
    </>
  );
}
