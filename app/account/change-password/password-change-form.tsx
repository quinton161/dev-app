"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function PasswordChangeForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const currentPassword = formData.get("currentPassword");
    const newPassword = formData.get("newPassword");
    const confirmPassword = formData.get("confirmPassword");

    if (newPassword !== confirmPassword) {
      setIsError(true);
      setMessage("The new passwords do not match.");
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/account/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update your password.");
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass = "glass-field px-4 py-3";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label
          htmlFor="current-password"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Current or temporary password
        </label>
        <input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="new-password"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          New password
        </label>
        <input
          id="new-password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={72}
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="confirm-password"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Confirm new password
        </label>
        <input
          id="confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={72}
          className={inputClass}
        />
        <p className="mt-2 text-xs text-slate-500">
          Use 12-72 UTF-8 bytes and choose a password different from your
          temporary password.
        </p>
      </div>
      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`rounded-2xl border p-3 text-sm backdrop-blur-md ${
            isError
              ? "border-rose-200/70 bg-rose-50/70 text-rose-700"
              : "border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="press sheen-hover w-full rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-4 py-3 font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-[1.06] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? "Updating..." : "Change password"}
      </button>
    </form>
  );
}
