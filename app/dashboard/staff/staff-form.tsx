"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UserRole } from "@/src/generated/prisma/enums";

type StaffRole = "ADMIN" | "ACADEMIC_COORDINATOR" | "INSTRUCTOR";

type StaffFormProps = {
  allowedRoles: StaffRole[];
};

type StaffFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: StaffRole;
  employeeCode: string;
};

function createEmptyForm(role: StaffRole): StaffFormValues {
  return {
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role,
    employeeCode: "",
  };
}

export default function StaffForm({ allowedRoles }: StaffFormProps) {
  const router = useRouter();
  const [form, setForm] = useState(() => createEmptyForm(allowedRoles[0]));
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isInstructor = form.role === UserRole.INSTRUCTOR;

  function updateField<K extends keyof StaffFormValues>(
    key: K,
    value: StaffFormValues[K],
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsSubmitting(true);

    const payload = {
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      password: form.password,
      role: form.role,
      ...(isInstructor ? { employeeCode: form.employeeCode } : {}),
    };

    try {
      const response = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Staff account creation failed.");
        return;
      }

      setMessage(result.message ?? "Staff account created successfully.");
      setForm(createEmptyForm(allowedRoles[0]));
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass = "glass-field px-3.5 py-2.5 text-sm";
  const labelClass = "mb-2 block text-sm font-medium text-slate-700";

  return (
    <section className="glass-panel glass-sheen rounded-3xl p-5 sm:p-6">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">
        Create a staff account
      </h2>
      <p className="mb-6 mt-2 text-sm text-slate-600">
        Staff must change their temporary password when they first sign in.
      </p>

      <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
        <div>
          <label
            htmlFor="staff-first-name"
            className={labelClass}
          >
            First name
          </label>
          <input
            id="staff-first-name"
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
            htmlFor="staff-last-name"
            className={labelClass}
          >
            Last name
          </label>
          <input
            id="staff-last-name"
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
            htmlFor="staff-email"
            className={labelClass}
          >
            Email address
          </label>
          <input
            id="staff-email"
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
            htmlFor="staff-role"
            className={labelClass}
          >
            Account role
          </label>
          <select
            id="staff-role"
            className={inputClass}
            value={form.role}
            onChange={(event) =>
              updateField("role", event.target.value as StaffRole)
            }
          >
            {allowedRoles.map((role) => (
              <option key={role} value={role}>
                {role.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>

        {isInstructor && (
          <div>
            <label
              htmlFor="staff-employee-code"
              className={labelClass}
            >
              Employee number
            </label>
            <input
              id="staff-employee-code"
              className={inputClass}
              value={form.employeeCode}
              onChange={(event) =>
                updateField("employeeCode", event.target.value)
              }
              placeholder="INS-001"
              required
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9-]+"
            />
          </div>
        )}

        <div className={isInstructor ? "" : "md:col-span-2"}>
          <label
            htmlFor="staff-password"
            className={labelClass}
          >
            Temporary password
          </label>
          <input
            id="staff-password"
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
            Use 12-72 UTF-8 bytes. The password is securely hashed, and the
            staff member must replace it at first sign-in.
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
            disabled={isSubmitting}
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_20px_38px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Creating account..." : "Create staff account"}
          </button>
        </div>
      </form>
    </section>
  );
}
