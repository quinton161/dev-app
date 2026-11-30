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

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-950 outline-none transition focus:border-blue-700 focus:ring-2 focus:ring-blue-100";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-950">Register a student</h2>
      <p className="mb-6 mt-2 text-sm text-slate-600">
        Create a student profile and linked login account.
      </p>

      <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="student-first-name"
            className="mb-2 block text-sm font-medium text-slate-700"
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
            className="mb-2 block text-sm font-medium text-slate-700"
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
            className="mb-2 block text-sm font-medium text-slate-700"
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
            className="mb-2 block text-sm font-medium text-slate-700"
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
            className="mb-2 block text-sm font-medium text-slate-700"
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
            className={`rounded-lg p-3 text-sm md:col-span-2 ${
              isError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
            }`}
          >
            {message}
          </p>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Registering..." : "Register student"}
          </button>
        </div>
      </form>
    </section>
  );
}
