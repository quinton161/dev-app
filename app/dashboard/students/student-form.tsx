"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type StudentFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  studentCode: string;
  password: string;
};

const emptyForm: StudentFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  studentCode: "",
  password: "",
};

export default function StudentForm() {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  function updateField(field: keyof StudentFormValues, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Student registration failed.");
        return;
      }

      setMessage("Student registered successfully.");
      setForm(emptyForm);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass = "glass-field px-4 py-3";
  const labelClass = "mb-2 block text-sm font-medium text-slate-700";

  return (
    <section className="glass-panel glass-sheen rounded-3xl p-5 sm:p-6">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">
        Register a student
      </h2>
      <p className="mt-2 mb-6 text-sm text-slate-600">
        Create a student profile and linked login account.
      </p>

      <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="student-first-name"
            className={labelClass}
          >
            First name
          </label>
          <input
            id="student-first-name"
            className={inputClass}
            autoComplete="given-name"
            value={form.firstName}
            onChange={(event) => updateField("firstName", event.target.value)}
            required
            minLength={2}
            maxLength={50}
          />
        </div>

        <div>
          <label
            htmlFor="student-last-name"
            className={labelClass}
          >
            Last name
          </label>
          <input
            id="student-last-name"
            className={inputClass}
            autoComplete="family-name"
            value={form.lastName}
            onChange={(event) => updateField("lastName", event.target.value)}
            required
            minLength={2}
            maxLength={50}
          />
        </div>

        <div>
          <label
            htmlFor="student-email"
            className={labelClass}
          >
            Email address
          </label>
          <input
            id="student-email"
            type="email"
            className={inputClass}
            autoComplete="email"
            value={form.email}
            onChange={(event) => updateField("email", event.target.value)}
            required
            maxLength={254}
          />
        </div>

        <div>
          <label
            htmlFor="student-code"
            className={labelClass}
          >
            Student number
          </label>
          <input
            id="student-code"
            className={inputClass}
            value={form.studentCode}
            onChange={(event) => updateField("studentCode", event.target.value)}
            placeholder="UH-2026-001"
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9-]+"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="student-password"
            className={labelClass}
          >
            Temporary password
          </label>
          <input
            id="student-password"
            type="password"
            className={inputClass}
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => updateField("password", event.target.value)}
            required
            minLength={12}
            maxLength={72}
          />
          <p className="mt-2 text-xs text-slate-500">
            Use 12 or more characters. Passwords are securely hashed before
            they are stored. The student must change this temporary password
            at their first sign-in.
          </p>
        </div>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`rounded-2xl border p-3 text-sm backdrop-blur-md md:col-span-2 ${
              isError
                ? "border-rose-200/70 bg-rose-50/70 text-rose-700"
                : "border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
            }`}
          >
            {message}
          </p>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-6 py-3 font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Registering..." : "Register student"}
          </button>
        </div>
      </form>
    </section>
  );
}
