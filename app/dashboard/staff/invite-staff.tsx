"use client";

import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { CopyValue } from "@/src/components/uhms/copy-value";
import { Field, inputClass } from "@/src/components/uhms/primitives";

type InviteRole = "INSTRUCTOR" | "STUDENT" | "ADMIN" | "ACADEMIC_COORDINATOR";

type InvitationResult = {
  code: string;
  email: string | null;
  expiresAt: string;
};

export function InviteStaff({ allowedRoles }: { allowedRoles: InviteRole[] }) {
  const [role, setRole] = useState<InviteRole>(allowedRoles[0] ?? "STUDENT");
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<InvitationResult | null>(null);

  const isInstructor = role === "INSTRUCTOR";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setErrors({});

    if (isInstructor && employeeCode.trim().length < 3) {
      setErrors({ employeeCode: "Enter the instructor's employee number." });
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/staff/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          email: email.trim(),
          employeeCode: isInstructor ? employeeCode.trim() : "",
          note: note.trim(),
        }),
      });
      const payload = (await response.json()) as {
        message?: string;
        code?: string;
        registerUrl?: string;
        invitation?: { email: string | null; expiresAt: string };
        errors?: Record<string, string[] | undefined>;
      };

      if (!response.ok || !payload.code) {
        if (payload.errors) {
          const fieldErrors: Record<string, string> = {};
          for (const [field, messages] of Object.entries(payload.errors)) {
            if (messages?.[0]) {
              fieldErrors[field] = messages[0];
            }
          }
          setErrors(fieldErrors);
        }
        setError(payload.message ?? "Unable to create the invitation.");
        return;
      }

      setResult({
        code: payload.code,
        email: payload.invitation?.email ?? null,
        expiresAt: payload.invitation?.expiresAt ?? "",
      });
      setEmail("");
      setEmployeeCode("");
      setNote("");
    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const registerUrl = `${window.location.origin}/register?invite=${result.code}`;

    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Invitation ready for {result.email ?? "the invitee"}. Send the code or
          the link privately; it is shown only once.
        </p>
        <CopyValue
          label="One-time invitation code"
          value={result.code}
          hint={
            result.expiresAt
              ? `Expires ${new Date(result.expiresAt).toLocaleDateString()} and can be used once.`
              : undefined
          }
        />
        <CopyValue label="Registration link" value={registerUrl} multiline />
        <button
          type="button"
          onClick={() => setResult(null)}
          className="text-sm font-semibold text-uhms-blue underline-offset-4 hover:underline"
        >
          Create another invitation
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor="invite-role">
          <select
            id="invite-role"
            value={role}
            onChange={(event) => setRole(event.target.value as InviteRole)}
            className={inputClass}
          >
            {allowedRoles.map((option) => (
              <option key={option} value={option}>
                {option.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Email address"
          htmlFor="invite-email"
          hint="Optional: restricts the code to one person."
          error={errors.email}
        >
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
            className={inputClass}
            placeholder="name@example.com"
          />
        </Field>
      </div>

      {isInstructor ? (
        <Field
          label="Employee number"
          htmlFor="invite-employee-code"
          hint="Becomes the instructor's employee number when they register."
          error={errors.employeeCode}
        >
          <input
            id="invite-employee-code"
            value={employeeCode}
            onChange={(event) => setEmployeeCode(event.target.value)}
            className={inputClass}
            placeholder="INS-001"
            maxLength={30}
          />
        </Field>
      ) : null}

      <Field label="Note" htmlFor="invite-note" hint="Optional context for the invitation record.">
        <input
          id="invite-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={inputClass}
          maxLength={200}
          placeholder="e.g. Software Development cohort 12"
        />
      </Field>

      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed inline-flex items-center gap-2 px-4 py-2.5 text-sm disabled:opacity-60"
      >
        <Send size={15} aria-hidden="true" />
        {submitting ? "Creating invitation..." : "Create invitation"}
      </button>
    </form>
  );
}
