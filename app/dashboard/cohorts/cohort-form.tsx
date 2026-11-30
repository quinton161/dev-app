"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CohortStatus } from "@/src/generated/prisma/enums";

export type InstructorOption = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
};

export type CohortFormValues = {
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  status: CohortStatus;
  instructorId: string;
};

type CohortFormProps = {
  instructors: InstructorOption[];
  initialValues?: CohortFormValues;
  cohortId?: string;
};

const emptyValues: CohortFormValues = {
  name: "",
  code: "",
  startDate: "",
  endDate: "",
  status: CohortStatus.PLANNED,
  instructorId: "",
};

const statuses = [
  { value: CohortStatus.PLANNED, label: "Planned" },
  { value: CohortStatus.ACTIVE, label: "Active" },
  { value: CohortStatus.COMPLETED, label: "Completed" },
  { value: CohortStatus.CANCELLED, label: "Cancelled" },
];

export default function CohortForm({
  instructors,
  initialValues,
  cohortId,
}: CohortFormProps) {
  const router = useRouter();
  const [values, setValues] = useState(initialValues ?? emptyValues);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField<K extends keyof CohortFormValues>(
    key: K,
    value: CohortFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsSubmitting(true);

    try {
      const response = await fetch(
        cohortId ? `/api/cohorts/${cohortId}` : "/api/cohorts",
        {
          method: cohortId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save cohort.");
        return;
      }

      setMessage(cohortId ? "Cohort updated." : "Cohort created.");
      if (!cohortId) {
        setValues(emptyValues);
      }
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-blue-700 focus:ring-2 focus:ring-blue-100";

  return (
    <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-cohort-name`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Cohort name
        </label>
        <input
          id={`${cohortId ?? "new"}-cohort-name`}
          className={inputClass}
          value={values.name}
          onChange={(event) => updateField("name", event.target.value)}
          required
          minLength={2}
          maxLength={100}
        />
      </div>

      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-cohort-code`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Cohort code
        </label>
        <input
          id={`${cohortId ?? "new"}-cohort-code`}
          className={inputClass}
          value={values.code}
          onChange={(event) => updateField("code", event.target.value)}
          placeholder="UH-2026-A"
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9-]+"
        />
      </div>

      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-start-date`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Start date
        </label>
        <input
          id={`${cohortId ?? "new"}-start-date`}
          type="date"
          className={inputClass}
          value={values.startDate}
          onChange={(event) => updateField("startDate", event.target.value)}
          required
        />
      </div>

      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-end-date`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          End date (optional)
        </label>
        <input
          id={`${cohortId ?? "new"}-end-date`}
          type="date"
          className={inputClass}
          value={values.endDate}
          onChange={(event) => updateField("endDate", event.target.value)}
        />
      </div>

      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-cohort-status`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Status
        </label>
        <select
          id={`${cohortId ?? "new"}-cohort-status`}
          className={inputClass}
          value={values.status}
          onChange={(event) =>
            updateField("status", event.target.value as CohortStatus)
          }
        >
          {statuses.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${cohortId ?? "new"}-instructor`}
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          Instructor
        </label>
        <select
          id={`${cohortId ?? "new"}-instructor`}
          className={inputClass}
          value={values.instructorId}
          onChange={(event) =>
            updateField("instructorId", event.target.value)
          }
        >
          <option value="">Unassigned</option>
          {instructors.map((instructor) => (
            <option key={instructor.id} value={instructor.id}>
              {instructor.firstName} {instructor.lastName} (
              {instructor.employeeCode})
            </option>
          ))}
        </select>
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
          disabled={isSubmitting}
          className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting
            ? "Saving..."
            : cohortId
              ? "Save cohort"
              : "Create cohort"}
        </button>
      </div>
    </form>
  );
}
