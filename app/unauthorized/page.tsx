import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AmbientBackground } from "@/src/components/uhms/ambient";

export default function UnauthorizedPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <AmbientBackground />
      <div className="glass-panel glass-sheen enter w-full max-w-md rounded-3xl p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/25">
          <ShieldAlert size={26} aria-hidden="true" />
        </span>
        <h1 className="title-gradient mt-5 text-3xl font-bold tracking-tight">
          Access denied
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          You do not have permission to access this page.
        </p>
        <Link
          href="/dashboard"
          className="press sheen-hover mt-6 inline-flex items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
        >
          Return to dashboard
        </Link>
      </div>
    </main>
  );
}
