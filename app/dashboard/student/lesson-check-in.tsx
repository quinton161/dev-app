"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LogIn } from "lucide-react";
import { buttonClass } from "@/src/components/uhms/primitives";
import { cn } from "@/src/components/uhms/cn";

export type LessonCheckInState = "CHECKED_IN" | "OPEN" | "NOT_OPEN" | "CLOSED";

export default function LessonCheckIn({
  planItemId,
  state,
  hint,
  checkedInLabel,
}: {
  planItemId: string;
  state: LessonCheckInState;
  hint: string;
  checkedInLabel?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [done, setDone] = useState("");

  async function checkIn() {
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planItemId }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to check in. Please try again.");
        return;
      }

      setDone(result.message ?? "Checked in.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (state === "CHECKED_IN" || done) {
    return (
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        <CheckCircle2 size={13} aria-hidden="true" />
        {done || `Checked in ${checkedInLabel ?? ""}`.trim()}
      </p>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={checkIn}
        disabled={state !== "OPEN" || pending}
        className={buttonClass({
          variant: state === "OPEN" ? "primary" : "secondary",
          size: "sm",
        })}
      >
        <LogIn size={14} aria-hidden="true" />
        {pending
          ? "Checking in…"
          : state === "OPEN"
            ? "Check in now"
            : state === "NOT_OPEN"
              ? "Check-in not open yet"
              : "Check-in closed"}
      </button>
      <span className="text-xs text-slate-500">{hint}</span>
      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "w-full text-xs",
            isError ? "text-rose-700" : "text-emerald-700",
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
