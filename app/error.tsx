"use client";

import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { AmbientBackground } from "@/src/components/uhms/ambient";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-16">
      <AmbientBackground />
      <div
        role="alert"
        className="glass-panel glass-sheen enter w-full max-w-lg rounded-3xl border-rose-300/50 p-8 text-center sm:p-10"
      >
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/25">
          <TriangleAlert size={26} aria-hidden="true" />
        </span>
        <p className="glass-chip mt-6 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-rose-700 uppercase">
          Something went wrong
        </p>
        <h1 className="title-gradient mt-3 text-3xl font-bold tracking-tight">
          We hit an unexpected snag.
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The page could not finish loading. Your account and saved work are
          unchanged. Try again, or head back to your dashboard.
        </p>
        {error.digest ? (
          <p className="mt-3 text-[11px] text-slate-400">
            Reference: <span className="font-mono">{error.digest}</span>
          </p>
        ) : null}
        <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="press sheen-hover inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06] sm:w-auto"
          >
            <RotateCcw size={16} aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/dashboard"
            className="press-soft inline-flex w-full items-center justify-center rounded-2xl border border-white/70 bg-white/50 px-5 py-2.5 text-sm font-semibold text-slate-700 backdrop-blur-md transition hover:bg-white/80 sm:w-auto"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
