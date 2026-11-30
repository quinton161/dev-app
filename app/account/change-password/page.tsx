import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "../../../auth";
import PasswordChangeForm from "./password-change-form";

export const dynamic = "force-dynamic";

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<PasswordPageLoading />}>
      <ChangePasswordContent />
    </Suspense>
  );
}

async function ChangePasswordContent() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  const mustChange = session.user.mustChangePassword;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-700">
          UHMS account security
        </p>
        <h1 className="mt-3 text-3xl font-bold text-slate-950">
          {mustChange ? "Set your password" : "Change password"}
        </h1>
        <p className="mb-6 mt-2 text-sm text-slate-600">
          {mustChange
            ? "Your administrator issued a temporary password. Change it now before continuing to your account."
            : "Update the password you use to sign in to UHMS."}
        </p>
        <PasswordChangeForm />
        {!mustChange ? (
          <p className="mt-5 text-center">
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-blue-700 hover:text-blue-900"
            >
              Back to dashboard
            </Link>
          </p>
        ) : null}
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
          className="mt-5 text-center"
        >
          <button
            type="submit"
            className="text-sm font-semibold text-slate-600 underline hover:text-slate-900"
          >
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}

function PasswordPageLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100">
      <p className="text-sm text-slate-600">Loading password settings...</p>
    </main>
  );
}
