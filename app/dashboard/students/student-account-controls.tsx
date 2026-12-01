"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type StudentAccountValues = {
  firstName: string;
  lastName: string;
  email: string;
  studentCode: string;
  isActive: boolean;
};

type StudentUpdateResult = {
  message?: string;
  student?: {
    studentCode: string;
    user: {
      firstName: string;
      lastName: string;
      email: string;
      isActive: boolean;
    };
  };
};

export default function StudentAccountControls({
  studentId,
  initialValues,
  canManage,
  isOwnProfile,
}: {
  studentId: string;
  initialValues: StudentAccountValues;
  canManage: boolean;
  isOwnProfile: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [passwordCopied, setPasswordCopied] = useState(false);

  function updateField<K extends keyof StudentAccountValues>(
    key: K,
    value: StudentAccountValues[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsSaving(true);

    const body = canManage
      ? values
      : { firstName: values.firstName, lastName: values.lastName, email: values.email };

    try {
      const response = await fetch(`/api/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: StudentUpdateResult = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update this profile.");
        return;
      }

      if (result.student) {
        setValues({
          firstName: result.student.user.firstName,
          lastName: result.student.user.lastName,
          email: result.student.user.email,
          studentCode: result.student.studentCode,
          isActive: result.student.user.isActive,
        });
      }

      setMessage(result.message ?? "Profile updated.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function resetPassword() {
    if (
      !window.confirm(
        "Create a temporary password for this student? Their current password will stop working immediately.",
      )
    ) {
      return;
    }

    setIsResetting(true);
    setIsError(false);
    setMessage("");
    setTemporaryPassword("");
    setPasswordCopied(false);

    try {
      const response = await fetch(
        `/api/students/${studentId}/reset-password`,
        { method: "POST" },
      );
      const result: { message?: string; temporaryPassword?: string } =
        await response.json();

      if (!response.ok || !result.temporaryPassword) {
        setIsError(true);
        setMessage(result.message ?? "Unable to reset the password.");
        return;
      }

      setTemporaryPassword(result.temporaryPassword);
      setMessage(result.message ?? "Temporary password created.");
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsResetting(false);
    }
  }

  async function copyTemporaryPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setPasswordCopied(true);
    } catch {
      setIsError(true);
      setMessage(
        "Could not copy automatically. Select and copy the temporary password manually.",
      );
    }
  }

  const inputClass =
    "glass-field px-4 py-3";

  return (
    <section className="space-y-8">
      <form onSubmit={saveProfile} className="grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="student-profile-first-name"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            First name
          </label>
          <input
            id="student-profile-first-name"
            className={inputClass}
            autoComplete="given-name"
            value={values.firstName}
            onChange={(event) => updateField("firstName", event.target.value)}
            required
            minLength={2}
            maxLength={50}
          />
        </div>
        <div>
          <label
            htmlFor="student-profile-last-name"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Last name
          </label>
          <input
            id="student-profile-last-name"
            className={inputClass}
            autoComplete="family-name"
            value={values.lastName}
            onChange={(event) => updateField("lastName", event.target.value)}
            required
            minLength={2}
            maxLength={50}
          />
        </div>
        <div>
          <label
            htmlFor="student-profile-email"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Email address
          </label>
          <input
            id="student-profile-email"
            type="email"
            className={inputClass}
            autoComplete="email"
            value={values.email}
            onChange={(event) => updateField("email", event.target.value)}
            required
            maxLength={254}
          />
        </div>
        {canManage && (
          <>
            <div>
              <label
                htmlFor="student-profile-code"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Student number
              </label>
              <input
                id="student-profile-code"
                className={inputClass}
                value={values.studentCode}
                onChange={(event) =>
                  updateField("studentCode", event.target.value)
                }
                required
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9-]+"
              />
            </div>
            <div className="glass-tile flex items-center gap-3 self-end rounded-2xl p-4">
              <input
                id="student-profile-active"
                type="checkbox"
                checked={values.isActive}
                onChange={(event) =>
                  updateField("isActive", event.target.checked)
                }
                className="size-4 accent-blue-700"
              />
              <label
                htmlFor="student-profile-active"
                className="text-sm font-medium text-slate-700"
              >
                Student account is active
              </label>
            </div>
          </>
        )}
        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`rounded-2xl p-3 text-sm backdrop-blur-md md:col-span-2 ${
              isError ? "border border-rose-200/70 bg-rose-50/70 text-rose-700" : "border border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
            }`}
          >
            {message}
          </p>
        )}
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={isSaving}
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed px-5 py-3 disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>

      {canManage && (
        <div className="border-t border-white/60 pt-6">
          <h3 className="font-semibold text-slate-900">Account access</h3>
          <p className="mt-1 text-sm text-slate-600">
            Resetting the password immediately invalidates the current password
            and requires the student to choose a new one at next sign-in.
          </p>
          <button
            type="button"
            onClick={() => void resetPassword()}
            disabled={isResetting || !values.isActive}
            className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed mt-4 px-4 py-2 text-sm text-slate-800 disabled:opacity-50"
          >
            {isResetting ? "Creating temporary password..." : "Reset password"}
          </button>
          {!values.isActive && (
            <p className="mt-2 text-xs text-slate-500">
              Reactivate the account before resetting its password.
            </p>
          )}
          {temporaryPassword && (
            <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">
                Copy this temporary password now
              </p>
              <p className="mt-1 text-sm text-amber-900">
                It is shown only once. Give it to the student through a secure
                channel.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  aria-label="Temporary password"
                  readOnly
                  value={temporaryPassword}
                  className={`${inputClass} font-mono`}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <button
                  type="button"
                  onClick={() => void copyTemporaryPassword()}
                  className="shrink-0 rounded-lg bg-amber-800 px-4 py-2 font-semibold text-white hover:bg-amber-900"
                >
                  {passwordCopied ? "Copied" : "Copy password"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {isOwnProfile && <ChangeOwnPassword />}
    </section>
  );
}

function ChangeOwnPassword() {
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);

    const form = event.currentTarget;
    const formData = new FormData(event.currentTarget);
    const currentPassword = formData.get("currentPassword");
    const newPassword = formData.get("newPassword");
    const confirmPassword = formData.get("confirmPassword");

    if (newPassword !== confirmPassword) {
      setIsError(true);
      setMessage("The new passwords do not match.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to change your password.");
        return;
      }

      form.reset();
      setMessage(result.message ?? "Password changed successfully.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass =
    "glass-field px-4 py-3";

  return (
    <form
      onSubmit={changePassword}
      className="grid gap-4 border-t border-white/60 pt-6"
    >
      <div>
        <h3 className="font-semibold text-slate-900">Change your password</h3>
        <p className="mt-1 text-sm text-slate-600">
          Enter your current password and choose a new one.
        </p>
      </div>
      {[
        {
          name: "currentPassword",
          label: "Current password",
          autocomplete: "current-password",
        },
        {
          name: "newPassword",
          label: "New password",
          autocomplete: "new-password",
        },
        {
          name: "confirmPassword",
          label: "Confirm new password",
          autocomplete: "new-password",
        },
      ].map((field) => (
        <div key={field.name}>
          <label
            htmlFor={`own-${field.name}`}
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            {field.label}
          </label>
          <input
            id={`own-${field.name}`}
            name={field.name}
            type="password"
            autoComplete={field.autocomplete}
            required
            minLength={field.name === "currentPassword" ? undefined : 12}
            maxLength={72}
            className={inputClass}
          />
        </div>
      ))}
      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`rounded-2xl p-3 text-sm backdrop-blur-md ${
            isError ? "border border-rose-200/70 bg-rose-50/70 text-rose-700" : "border border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? "Updating..." : "Change password"}
        </button>
      </div>
    </form>
  );
}
