import Link from "next/link";
import { Compass, MoveLeft } from "lucide-react";
import { AmbientBackground } from "@/src/components/uhms/ambient";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-16">
      <AmbientBackground />
      <div className="glass-panel glass-sheen enter w-full max-w-lg rounded-3xl p-8 text-center sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-uhms-blue/10 text-uhms-blue ring-1 ring-uhms-blue/20">
          <Compass size={26} aria-hidden="true" />
        </span>
        <p className="glass-chip mt-6 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-uhms-blue uppercase">
          404 · Off the map
        </p>
        <h1 className="title-gradient mt-3 text-3xl font-bold tracking-tight">
          This page isn’t part of the curriculum.
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The link may be out of date, or the page may have moved. Your work and
          account are safe.
        </p>
        <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <Link
            href="/dashboard"
            className="press sheen-hover inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06] sm:w-auto"
          >
            <MoveLeft size={16} aria-hidden="true" />
            Back to dashboard
          </Link>
          <Link
            href="/login"
            className="press-soft inline-flex w-full items-center justify-center rounded-2xl border border-white/70 bg-white/50 px-5 py-2.5 text-sm font-semibold text-slate-700 backdrop-blur-md transition hover:bg-white/80 sm:w-auto"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
