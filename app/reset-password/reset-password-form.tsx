"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { AuthShell, type AuthStep } from "@/src/components/uhms/auth-shell";
import {
  AuthAlert,
  AuthFooterLinks,
  AuthHeading,
  AuthPasswordInput,
  AuthSubmitButton,
} from "@/src/components/uhms/auth-fields";

const steps: AuthStep[] = [
  {
    title: "Open your one-time link",
    description: "The link comes from the academic office and expires in one hour.",
    icon: KeyRound,
  },
  {
    title: "Choose a new password",
    description: "Your new password must be different from the previous one.",
    icon: Lock,
  },
  {
    title: "Sign back in",
    description: "Your session continues with the account type assigned to you.",
    icon: ShieldCheck,
  },
];

export function ResetPasswordForm({ token = "" }: { token?: string }) {

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const next: Record<string, string> = {};
    const bytes = new TextEncoder().encode(password).length;

    if (password.length < 12) {
      next.password = "Use at least 12 characters.";
    } else if (bytes > 72) {
      next.password = "Use at most 72 characters.";
    }

    if (confirmPassword !== password) {
      next.confirmPassword = "The passwords do not match.";
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const payload = (await response.json()) as {
        message?: string;
        errors?: Record<string, string[] | undefined>;
      };

      if (!response.ok) {
        if (payload.errors) {
          const fieldErrors: Record<string, string> = {};
          for (const [field, messages] of Object.entries(payload.errors)) {
            if (messages?.[0]) {
              fieldErrors[field] = messages[0];
            }
          }
          setErrors(fieldErrors);
        }

        setFormError(payload.message ?? "Unable to reset your password.");
        return;
      }

      setDone(true);
    } catch {
      setFormError("Unable to connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthShell
        title="Choose a new password"
        description="Reset links are issued by the UHMS academic office."
        steps={steps}
      >
        <AuthHeading
          title="This link is incomplete"
          description="A reset link includes a one-time token. Open the link exactly as it was shared with you."
        />
        <AuthAlert>
          No reset token was found in this address. Request a new link and open it
          from the start.
        </AuthAlert>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <Link
            href="/forgot-password"
            className="press inline-flex items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
          >
            Request a reset link
          </Link>
          <Link
            href="/login"
            className="press inline-flex items-center justify-center rounded-2xl border border-white/80 bg-white/60 px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white/85"
          >
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Choose a new password"
      description="Reset links are single-use. Your new password protects every role and cohort you can access."
      steps={steps}
    >
      {done ? (
        <div>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/25">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <h2 className="title-gradient mt-5 text-2xl font-bold tracking-tight">
            Password updated
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your password has been changed and the reset link can no longer be
            used.
          </p>
          <Link
            href="/login"
            className="press sheen-hover mt-6 inline-flex w-full items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-3 text-sm font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <>
          <AuthHeading
            title="Set a new password"
            description="Use at least 12 characters. Choose something you have not used before."
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <AuthPasswordInput
              id="new-password"
              label="New password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              showStrength
            />
            <AuthPasswordInput
              id="confirm-password"
              label="Confirm new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={errors.confirmPassword}
            />

            {formError ? <AuthAlert>{formError}</AuthAlert> : null}

            <AuthSubmitButton loading={submitting} loadingLabel="Updating...">
              Change password
            </AuthSubmitButton>
          </form>

          <AuthFooterLinks>
            <Link
              href="/login"
              className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </AuthFooterLinks>
        </>
      )}
    </AuthShell>
  );
}
