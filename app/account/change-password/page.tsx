import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { auth, signOut } from "../../../auth";
import { AmbientBackground } from "@/src/components/uhms/ambient";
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
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <AmbientBackground />
      <div className="glass-panel glass-sheen enter relative w-full max-w-lg overflow-hidden rounded-[2rem] p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-52 w-52 rounded-full bg-blue-400/20 blur-3xl"
        />
        <span className="glass-chip inline-flex h-11 w-11 items-center justify-center rounded-2xl text-uhms-blue">
          <KeyRound size={19} aria-hidden="true" />
        </span>
        <p className="mt-5 inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-uhms-blue uppercase">
          <ShieldCheck size={13} aria-hidden="true" />
          UHMS account security
        </p>
        <h1 className="title-gradient mt-2 text-3xl font-semibold tracking-tight">
          {mustChange ? "Set your password" : "Change password"}
        </h1>
        <p className="mt-2 mb-6 text-sm leading-6 text-slate-600">
          {mustChange
            ? "Your administrator issued a temporary password. Change it now before continuing to your account."
            : "Update the password you use to sign in to UHMS."}
        </p>
        <PasswordChangeForm />
        {!mustChange ? (
          <p className="mt-5 text-center">
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-uhms-blue underline-offset-4 hover:underline"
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
            className="text-sm font-semibold text-slate-500 underline-offset-4 transition hover:text-slate-800 hover:underline"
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
    <main className="relative flex min-h-screen items-center justify-center px-4">
      <AmbientBackground />
      <div className="glass-panel w-full max-w-lg rounded-[2rem] p-8" role="status">
        <span className="skeleton block h-4 w-32 rounded-full" />
        <span className="skeleton mt-4 block h-8 w-2/3 rounded-2xl" />
        <span className="skeleton mt-6 block h-11 w-full rounded-2xl" />
        <span className="skeleton mt-3 block h-11 w-full rounded-2xl" />
        <span className="skeleton mt-3 block h-11 w-full rounded-2xl" />
      </div>
    </main>
  );
}
