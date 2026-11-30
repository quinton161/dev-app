import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  Clock3,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AuthShell, type AuthStep } from "@/src/components/uhms/auth-shell";
import { cn } from "@/src/components/uhms/cn";
import { inputClass } from "@/src/components/uhms/primitives";
import { prisma } from "@/src/lib/prisma";
import { maskEmail } from "@/src/lib/registration";

export const metadata: Metadata = {
  title: "Verify your account · Uncommon Hub",
};

const steps: AuthStep[] = [
  {
    title: "Create your account",
    description: "Register with your name, email and phone number.",
    icon: ShieldCheck,
  },
  {
    title: "Administrator review",
    description: "The academic office confirms your enrolment details.",
    icon: Search,
  },
  {
    title: "Activated and ready",
    description: "Sign in as soon as your account is approved.",
    icon: BadgeCheck,
  },
];

const referencePattern = /^[a-f0-9]{32}$/;

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawReference = Array.isArray(params.ref) ? params.ref[0] : params.ref;
  const reference = rawReference?.trim() ?? "";
  const hasReference = reference.length > 0;

  const registration =
    hasReference && referencePattern.test(reference)
      ? await prisma.user.findUnique({
          where: { registrationRef: reference },
          select: {
            firstName: true,
            email: true,
            registrationStatus: true,
            createdAt: true,
            reviewedAt: true,
          },
        })
      : null;

  return (
    <AuthShell
      title="Verify your account"
      description="UHMS confirms every new student account before it can be used, so cohort data stays accurate."
      steps={steps}
    >
      <div className="mb-7">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">
          Account verification
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Check the status of a registration, or enter the reference from your
          sign-up confirmation.
        </p>
      </div>

      <form action="/verify-email" method="get" className="mb-5">
        <label
          htmlFor="ref"
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          Registration reference
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="ref"
            name="ref"
            defaultValue={reference}
            placeholder="Paste the reference from your registration"
            spellCheck={false}
            autoComplete="off"
            className={cn(inputClass, "flex-1 font-mono text-xs")}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-uhms-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            <Search size={15} aria-hidden="true" />
            Check status
          </button>
        </div>
      </form>

      {hasReference && !registration ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-6 text-rose-800"
        >
          We could not find a registration with that reference. Check that you
          copied the whole reference from your sign-up screen.
        </p>
      ) : null}

      {registration ? (
        <StatusCard
          firstName={registration.firstName}
          email={maskEmail(registration.email)}
          status={registration.registrationStatus}
          submittedAt={registration.createdAt}
        />
      ) : !hasReference ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-6 text-sm leading-6 text-slate-600">
          <p className="font-semibold text-slate-800">Where is my reference?</p>
          <p className="mt-1">
            It is shown once, right after you create your account, and you can
            copy it from that screen. If you have lost it, contact the academic
            office with your account email.
          </p>
        </div>
      ) : null}

      <p className="mt-6 text-center text-sm text-slate-600">
        <Link
          href="/login"
          className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}

function StatusCard({
  firstName,
  email,
  status,
  submittedAt,
}: {
  firstName: string;
  email: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedAt: Date;
}) {
  if (status === "APPROVED") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-emerald-600 ring-1 ring-emerald-200">
          <BadgeCheck size={22} aria-hidden="true" />
        </span>
        <h3 className="mt-3 font-semibold text-emerald-900">
          You are verified, {firstName}
        </h3>
        <p className="mt-1 text-sm leading-6 text-emerald-800">
          {email} is active. Sign in with the password you chose during
          registration.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (status === "REJECTED") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-rose-600 ring-1 ring-rose-200">
          <XCircle size={22} aria-hidden="true" />
        </span>
        <h3 className="mt-3 font-semibold text-rose-900">Registration declined</h3>
        <p className="mt-1 text-sm leading-6 text-rose-800">
          The academic office could not confirm this registration. Contact them
          with your enrolment details, or register again if your information has
          changed.
        </p>
        <Link
          href="/register"
          className="mt-4 inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-rose-800 ring-1 ring-rose-200 ring-inset transition hover:bg-rose-100"
        >
          Start a new registration
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
        <Clock3 size={22} aria-hidden="true" />
      </span>
      <h3 className="mt-3 font-semibold text-amber-900">
        Waiting for administrator review
      </h3>
      <p className="mt-1 text-sm leading-6 text-amber-900/90">
        {firstName}, your registration for {email} was submitted on{" "}
        {submittedAt.toLocaleDateString()}. You can sign in once an administrator
        approves it.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/verify-email"
          className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 ring-inset transition hover:bg-amber-100"
        >
          <Search size={14} aria-hidden="true" />
          Check again
        </Link>
        <Link
          href="/login"
          className="inline-flex items-center rounded-xl px-3.5 py-2 text-sm font-semibold text-amber-900 underline-offset-4 hover:underline"
        >
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
