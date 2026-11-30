import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 px-4 text-center">
      <h1 className="text-3xl font-bold text-slate-950">Access denied</h1>
      <p className="text-slate-600">
        You do not have permission to access this page.
      </p>
      <Link
        href="/dashboard"
        className="font-semibold text-blue-700 underline underline-offset-4"
      >
        Return to dashboard
      </Link>
    </main>
  );
}
