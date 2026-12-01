"use client";

export default function AdminDashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      role="alert"
      className="glass-panel glass-sheen enter mx-auto max-w-3xl rounded-3xl border-rose-300/50 p-6 sm:p-8"
    >
      <p className="inline-flex items-center gap-2 rounded-full bg-rose-500/12 px-3 py-1 text-[10px] font-semibold tracking-[0.16em] text-rose-700 uppercase ring-1 ring-rose-500/20 ring-inset">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Dashboard unavailable
      </p>
      <h1 className="title-gradient mt-3 text-2xl font-bold tracking-tight">
        We couldn’t load the administrator overview.
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your account and access are unchanged. Please try again; if the issue
        continues, use the management links in the dashboard navigation.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="press sheen-hover mt-5 inline-flex min-h-10 items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-2 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
      >
        Try again
      </button>
    </section>
  );
}
