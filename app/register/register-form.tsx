"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  IdCard,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { AuthShell, type AuthStep } from "@/src/components/uhms/auth-shell";
import { HubPicker } from "@/src/components/uhms/hub-picker";
import {
  AuthAlert,
  AuthCheckbox,
  AuthFooterLinks,
  AuthHeading,
  AuthInput,
  AuthPasswordInput,
  AuthSelect,
  AuthSubmitButton,
} from "@/src/components/uhms/auth-fields";
import type { HubBrand } from "@/src/lib/hubs";
import { DIAL_CODES } from "@/src/lib/registration";

const steps: AuthStep[] = [
  {
    title: "Create your account",
    description: "Tell us who you are and choose your sign-in details.",
    icon: UserPlus,
  },
  {
    title: "Complete your profile",
    description: "Your name, cohort and programme are linked by the academic office.",
    icon: CalendarDays,
  },
  {
    title: "Verify your identity",
    description: "An administrator confirms your enrolment before your first sign-in.",
    icon: ShieldCheck,
  },
];

type FormValues = {
  fullName: string;
  email: string;
  dialCode: string;
  phone: string;
  username: string;
  password: string;
  confirmPassword: string;
  invitationCode: string;
};

type FieldErrors = Record<string, string>;

type RegistrationResult = {
  status: "PENDING" | "APPROVED";
  reference: string | null;
  role: string;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function RegisterForm({
  invite = "",
  hub,
}: {
  invite?: string;
  hub: HubBrand;
}) {
  const inviteFromLink = invite;

  const [values, setValues] = useState<FormValues>({
    fullName: "",
    email: "",
    dialCode: "+263",
    phone: "",
    username: "",
    password: "",
    confirmPassword: "",
    invitationCode: inviteFromLink,
  });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) {
        return previous;
      }

      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  function validate() {
    const next: FieldErrors = {};
    const digits = values.phone.replace(/\D/g, "");
    const passwordBytes = new TextEncoder().encode(values.password).length;

    if (values.fullName.trim().length < 2) {
      next.fullName = "Enter your full name.";
    }

    if (!emailPattern.test(values.email.trim())) {
      next.email = "Enter a valid email address.";
    }

    if (digits.length < 6 || digits.length > 14) {
      next.phone = "Enter a valid phone number.";
    }

    if (
      values.username.trim().length > 0 &&
      !/^[a-zA-Z0-9._-]{3,24}$/.test(values.username.trim())
    ) {
      next.username =
        "Use 3–24 letters, numbers, dots, hyphens or underscores.";
    }

    if (values.password.length < 12) {
      next.password = "Use at least 12 characters.";
    } else if (passwordBytes > 72) {
      next.password = "Use at most 72 characters.";
    }

    if (values.confirmPassword !== values.password) {
      next.confirmPassword = "The passwords do not match.";
    }

    if (!terms) {
      next.terms = "Accept the terms and privacy policy to continue.";
    }

    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const validation = validate();

    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          dialCode: values.dialCode,
          phone: values.phone.trim(),
          username: values.username.trim(),
          password: values.password,
          confirmPassword: values.confirmPassword,
          termsAccepted: terms,
          invitationCode: values.invitationCode.trim(),
          hubId: hub.id,
        }),
      });

      const payload = (await response.json()) as {
        message?: string;
        status?: "PENDING" | "APPROVED";
        reference?: string | null;
        role?: string;
        errors?: Record<string, string[] | undefined>;
      };

      if (response.status === 201 && payload.status) {
        setResult({
          status: payload.status,
          reference: payload.reference ?? null,
          role: payload.role ?? "STUDENT",
        });
        return;
      }

      if (payload.errors) {
        const fieldErrors: FieldErrors = {};

        for (const [field, messages] of Object.entries(payload.errors)) {
          const message = messages?.[0];
          if (message) {
            fieldErrors[field] = message;
          }
        }

        setErrors(fieldErrors);
      }

      setFormError(
        payload.message ?? "We could not create your account. Please try again.",
      );
    } catch {
      setFormError("Unable to connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      hub={hub}
      title="Start Your Journey"
      description={`Join ${hub.name} and keep your programme, cohort and assessments together in one place.`}
      steps={steps}
    >
      {result ? (
        <RegistrationOutcome result={result} />
      ) : (
        <>
          <HubPicker current={hub} prompt="Joining which hub?" />
          <AuthHeading
            title="Create your account"
            description="Student registration is open. Instructors and staff join with an invitation code issued by an administrator."
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <AuthInput
              id="full-name"
              label="Full name"
              icon={User}
              value={values.fullName}
              onChange={(event) => update("fullName", event.target.value)}
              autoComplete="name"
              placeholder="Tariro Moyo"
              error={errors.fullName}
            />

            <AuthInput
              id="email"
              label="Email address"
              type="email"
              icon={Mail}
              value={values.email}
              onChange={(event) => update("email", event.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email}
            />

            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3">
              <AuthSelect
                id="dial-code"
                label="Country code"
                value={values.dialCode}
                onChange={(event) => update("dialCode", event.target.value)}
                className="pr-2"
              >
                {DIAL_CODES.map((country) => (
                  <option key={`${country.code}-${country.country}`} value={country.code}>
                    {country.code} · {country.country}
                  </option>
                ))}
              </AuthSelect>
              <AuthInput
                id="phone"
                label="Phone number"
                type="tel"
                icon={Phone}
                value={values.phone}
                onChange={(event) => update("phone", event.target.value)}
                autoComplete="tel-national"
                placeholder="77 123 4567"
                inputMode="tel"
                error={errors.phone}
              />
            </div>

            <AuthInput
              id="username"
              label="Username"
              icon={IdCard}
              value={values.username}
              onChange={(event) => update("username", event.target.value)}
              autoComplete="username"
              placeholder="tariro.m"
              optional
              hint="You can sign in with either your email address or this username."
              error={errors.username}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <AuthPasswordInput
                id="password"
                label="Password"
                value={values.password}
                onChange={(value) => update("password", value)}
                autoComplete="new-password"
                error={errors.password}
                showStrength
              />
              <AuthPasswordInput
                id="confirm-password"
                label="Confirm password"
                value={values.confirmPassword}
                onChange={(value) => update("confirmPassword", value)}
                autoComplete="new-password"
                error={errors.confirmPassword}
              />
            </div>

            <div className="glass-tile rounded-2xl p-3.5">
              <AuthInput
                id="invitation-code"
                label="Invitation code"
                icon={KeyRound}
                value={values.invitationCode}
                onChange={(event) => update("invitationCode", event.target.value)}
                placeholder="Paste the code from your invitation"
                optional
                hint="Instructors and staff must use the code issued by an administrator. Leave blank for student registration."
                error={errors.invitationCode}
              />
            </div>

            <AuthCheckbox
              id="terms"
              checked={terms}
              onChange={setTerms}
              error={errors.terms}
            >
              I agree to the {hub.name} terms of use and privacy policy, and I
              confirm that the details I have entered are accurate.
            </AuthCheckbox>

            {formError ? <AuthAlert>{formError}</AuthAlert> : null}

            <AuthSubmitButton loading={submitting} loadingLabel="Creating account...">
              Create account
            </AuthSubmitButton>
          </form>

          <AuthFooterLinks>
            Already have an account?{" "}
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

function RegistrationOutcome({ result }: { result: RegistrationResult }) {
  const [copied, setCopied] = useState(false);

  async function copyReference() {
    if (!result.reference) {
      return;
    }

    try {
      await navigator.clipboard.writeText(result.reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (result.status === "APPROVED") {
    return (
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/25">
          <BadgeCheck size={26} aria-hidden="true" />
        </span>
        <h2 className="title-gradient mt-5 text-2xl font-bold tracking-tight">
          Your account is ready
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Your invitation code verified your identity. Sign in with the email
          address or username you just chose.
        </p>
        <Link
          href="/login"
          className="press sheen-hover mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-3 text-sm font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/14 text-amber-600 ring-1 ring-amber-500/25">
        <Clock3 size={26} aria-hidden="true" />
      </span>
      <h2 className="title-gradient mt-5 text-2xl font-bold tracking-tight">
        Verify your identity
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your account has been created and is waiting for an administrator to
        confirm your enrolment. You will be able to sign in as soon as it is
        approved.
      </p>

      <ol className="mt-5 space-y-3">
        {[
          "Your registration is queued for the academic office.",
          "An administrator checks your details against the enrolment list.",
          "Once approved, sign in with your email address or username.",
        ].map((item, index) => (
          <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-uhms-blue-soft text-[11px] font-bold text-uhms-blue">
              {index + 1}
            </span>
            {item}
          </li>
        ))}
      </ol>

      {result.reference ? (
        <div className="glass-tile mt-5 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
            Registration reference
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <code className="truncate font-mono text-xs text-slate-800">
              {result.reference}
            </code>
            <button
              type="button"
              onClick={copyReference}
              className="press-soft inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/80 bg-white/70 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white/90"
            >
              {copied ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <ClipboardCheck size={13} aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Keep this reference. You can use it to check your verification status.
          </p>
        </div>
      ) : null}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Link
          href={`/verify-email?ref=${result.reference ?? ""}`}
          className="press inline-flex items-center justify-center rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06]"
        >
          Check status
        </Link>
        <Link
          href="/login"
          className="press inline-flex items-center justify-center rounded-2xl border border-white/80 bg-white/60 px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white/85"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
