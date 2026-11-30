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
      className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-rose-700">
        Dashboard unavailable
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-950">
        We couldn’t load the administrator overview.
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your account and access are unchanged. Please try again; if the issue
        continues, use the management links in the dashboard navigation.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-5 inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
      >
        Try again
      </button>
    </section>
  );
}
