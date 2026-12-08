"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Settings2 } from "lucide-react";
import {
  EmptyState,
  Panel,
  StatusBadge,
  buttonClass,
  formatLabel,
} from "@/src/components/uhms/primitives";
import { cn } from "@/src/components/uhms/cn";

export type NotificationItem = {
  id: string;
  category: string;
  title: string;
  detail: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
  studentId: string | null;
};

const categoryOrder = [
  "ACADEMIC",
  "ASSESSMENT",
  "PROJECT",
  "CURRICULUM",
  "ATTENDANCE",
  "ACCOUNT",
];

export default function NotificationCentre({
  initialNotifications,
  initialUnread,
  initialMuted,
}: {
  initialNotifications: NotificationItem[];
  initialUnread: number;
  initialMuted: string[];
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnread);
  const [muted, setMuted] = useState<string[]>(initialMuted);
  const [filter, setFilter] = useState<string>("ALL");
  const [showSettings, setShowSettings] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const visible =
    filter === "ALL"
      ? notifications.filter((item) => !muted.includes(item.category))
      : notifications.filter((item) => item.category === filter);

  const categories = categoryOrder.filter(
    (category) =>
      category === filter || notifications.some((item) => item.category === category),
  );

  async function send(
    body: Record<string, unknown>,
    key: string,
    successFallback: string,
  ) {
    setPending(key);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update notifications.");
        return;
      }

      setMessage(result.message ?? successFallback);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function markRead(item: NotificationItem) {
    setNotifications((rows) =>
      rows.map((row) =>
        row.id === item.id
          ? { ...row, readAt: row.readAt ?? new Date().toISOString() }
          : row,
      ),
    );
    setUnread((count) => Math.max(0, count - (item.readAt ? 0 : 1)));
    await send({ notificationId: item.id }, item.id, "Notification marked as read.");
  }

  async function markAll() {
    setPending("all");
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to mark notifications as read.");
        return;
      }

      setNotifications((rows) =>
        rows.map((row) => ({
          ...row,
          readAt: row.readAt ?? new Date().toISOString(),
        })),
      );
      setUnread(0);
      setMessage(result.message ?? "All notifications marked as read.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function savePreferences(nextMuted: string[]) {
    setPending("preferences");
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mutedCategories: nextMuted, emailEnabled: false }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save preferences.");
        return;
      }

      setMuted(nextMuted);
      setMessage(result.message ?? "Preferences saved.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            isError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 glass-panel glass-sheen rounded-3xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={filter === "ALL"}
            onClick={() => setFilter("ALL")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              filter === "ALL"
                ? "bg-uhms-blue text-white"
                : "bg-white/45 text-slate-600 hover:bg-white/80 hover:text-slate-900",
            )}
          >
            All
          </button>
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={filter === category}
              onClick={() => setFilter(category)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                filter === category
                  ? "bg-uhms-blue text-white"
                  : "bg-white/45 text-slate-600 hover:bg-white/80 hover:text-slate-900",
              )}
            >
              {formatLabel(category)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-uhms-blue-soft px-2.5 py-1 text-xs font-semibold text-uhms-blue">
            {unread} unread
          </span>
          <button
            type="button"
            onClick={() => void markAll()}
            disabled={pending === "all" || unread === 0}
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            <CheckCheck size={13} aria-hidden="true" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((open) => !open)}
            className={buttonClass({ variant: "ghost", size: "sm" })}
            aria-expanded={showSettings}
          >
            <Settings2 size={13} aria-hidden="true" />
            Preferences
          </button>
        </div>
      </div>

      {showSettings ? (
        <Panel
          title="Notification preferences"
          description="Mute the categories you do not need. Muted alerts are hidden here but stay in your history."
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {categoryOrder.map((category) => {
              const isMuted = muted.includes(category);
              return (
                <label
                  key={category}
                  className="flex items-center justify-between gap-3 glass-tile rounded-2xl px-4 py-3 text-sm"
                >
                  <span className="font-medium text-slate-800">
                    {formatLabel(category)}
                  </span>
                  <input
                    type="checkbox"
                    checked={!isMuted}
                    disabled={pending === "preferences"}
                    onChange={() => {
                      const next = isMuted
                        ? muted.filter((entry) => entry !== category)
                        : [...muted, category];
                      void savePreferences(next);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-uhms-blue focus:ring-uhms-blue"
                  />
                </label>
              );
            })}
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            Email delivery needs an email provider configured for this
            installation. Notifications are in-app until one is connected.
          </p>
        </Panel>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Nothing here yet"
          description="Deadlines, published results, project reviews, lesson changes and academic alerts appear automatically as records change."
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-white/50">
            {visible.map((item) => (
              <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      item.readAt ? "bg-slate-200" : "bg-uhms-blue",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <StatusBadge status={item.category} />
                      <time
                        dateTime={item.createdAt}
                        className="text-[11px] text-slate-400"
                      >
                        {new Date(item.createdAt).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {item.detail}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="text-xs font-semibold text-uhms-blue hover:text-blue-800"
                          onClick={() => {
                            if (!item.readAt) {
                              void markRead(item);
                            }
                          }}
                        >
                          Open record →
                        </Link>
                      ) : null}
                      {!item.readAt ? (
                        <button
                          type="button"
                          onClick={() => void markRead(item)}
                          disabled={pending === item.id}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Mark as read
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
