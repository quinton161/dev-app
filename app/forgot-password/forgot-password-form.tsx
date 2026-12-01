"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { AuthShell, type AuthStep } from "@/src/components/uhms/auth-shell";
import {
  AuthAlert,
  AuthFooterLinks,
  AuthHeading,
  AuthInput,
  AuthSubmitButton,
} from "@/src/components/uhms/auth-fields";

const steps: AuthStep[] = [
  {
    title: "Send your request",
    description: "Tell us the email address on your UHMS account.",
    icon: KeyRound,
  },
  {
    title: "Administrator review",
    description: "The academic office confirms the request and issues a one-time link.",
    icon: ShieldCheck,
  },
  {
    title: "Choose a new password",
    description: "The link expires after one hour and can be used once.",
    icon: CheckCircle2,
  },
];

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        setError(payload.message ?? "Unable to send your request.");
        return;
      }

      setMessage(
        payload.message ??
          "Your request has been sent to the academic office.",
      );
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Regain access safely"
      description="Password recovery in UHMS is confirmed by the academic office, so only the right person regains access."
      steps={steps}
    >
      {message ? (
        <div>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/25">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <h2 className="title-gradient mt-5 text-2xl font-bold tracking-tight">
            Request received
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
          <p className="glass-tile mt-4 rounded-2xl px-3.5 py-3 text-xs leading-5 text-slate-500">
            UHMS does not send email automatically. Share your account email with
            the academic office so they can match your request.
          </p>
          <Link
            href="/login"
            className="press sheen-hover mt-6 inline-flex w-full items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-3 text-sm font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <>
          <AuthHeading
            title="Forgot your password?"
            description="Enter the email address on your account. An administrator will issue a one-time reset link."
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            <AuthInput
              id="email"
              label="Email address"
              type="email"
              icon={Mail}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
            />

            {error ? <AuthAlert>{error}</AuthAlert> : null}

            <AuthSubmitButton loading={submitting} loadingLabel="Sending request...">
              Request a reset link
            </AuthSubmitButton>
          </form>

          <AuthFooterLinks>
            Remembered it?{" "}
            <Link
              href="/login"
              className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </AuthFooterLinks>
        </>
      )}
    </AuthShell>
  );
}
