"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import {
  CalendarCheck,
  GraduationCap,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthShell, type AuthStep } from "@/src/components/uhms/auth-shell";
import { HubPicker } from "@/src/components/uhms/hub-picker";
import type { HubBrand } from "@/src/lib/hubs";
import {
  AuthAlert,
  AuthFooterLinks,
  AuthHeading,
  AuthInput,
  AuthPasswordInput,
  AuthSubmitButton,
} from "@/src/components/uhms/auth-fields";

const steps: AuthStep[] = [
  {
    title: "One academic calendar",
    description: "Approved teaching plans reach instructors, students and administrators.",
    icon: CalendarCheck,
  },
  {
    title: "Your cohorts, your data",
    description: "Every account sees only the cohorts and records it is authorised for.",
    icon: GraduationCap,
  },
  {
    title: "Secure by default",
    description: "Role-based access, temporary passwords and verified accounts.",
    icon: ShieldCheck,
  },
];

export function LoginForm({
  authError,
  hub,
}: {
  authError?: string;
  hub: HubBrand;
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signIn("credentials", {
        email: identifier.trim(),
        password,
        redirectTo: "/dashboard",
      });
    } catch {
      setError("Unable to sign in. Check your details and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      hub={hub}
      eyebrow="WELCOME BACK"
      title="Your workspace is ready"
      description={`Sign in to ${hub.name} to manage your cohort, curriculum and assessments.`}
      steps={steps}
    >
      <HubPicker current={hub} prompt="Signing in to" />
      <AuthHeading
        title="Sign in"
        description={`Use the email address or username and password on your ${hub.name} account.`}
        aside={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-uhms-blue-soft px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-uhms-blue uppercase">
            <User size={12} aria-hidden="true" />
            Account access
          </span>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthInput
          id="identifier"
          name="email"
          label="Email or username"
          icon={User}
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          autoComplete="username"
          placeholder="you@example.com"
          required
        />

        <div>
          <AuthPasswordInput
            id="password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          <div className="mt-2 text-right">
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-uhms-blue underline-offset-4 hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
        </div>

        {authError === "CredentialsSignin" && (
          <AuthAlert>
            Sign-in failed. Check your email or username and password. Pending
            registrations must be approved first.
          </AuthAlert>
        )}

        {authError === "Configuration" && (
          <AuthAlert>
            Sign-in is not available because the server is missing its
            configuration. An administrator must set <code>AUTH_SECRET</code>{" "}
            and <code>DATABASE_URL</code> in the hosting environment, then
            redeploy.
          </AuthAlert>
        )}

        {authError &&
          authError !== "CredentialsSignin" &&
          authError !== "Configuration" && (
            <AuthAlert>
              We could not complete sign-in. Please try again.
            </AuthAlert>
          )}

        {error ? <AuthAlert>{error}</AuthAlert> : null}

        <AuthSubmitButton loading={loading} loadingLabel="Signing in...">
          Sign in
        </AuthSubmitButton>
      </form>

      <AuthFooterLinks>
        New to {hub.name}?{" "}
        <Link
          href="/register"
          className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </AuthFooterLinks>

      <p className="mt-6 rounded-xl border border-hairline bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-500">
        Your account type is assigned by the institution. Administrators cannot
        be created through public registration.
      </p>
    </AuthShell>
  );
}
