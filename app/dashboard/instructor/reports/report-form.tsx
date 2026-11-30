"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Panel, inputClass } from "@/src/components/uhms/primitives";
import { cn } from "@/src/components/uhms/cn";

export type SubmittedReport = {
  id: string;
  type: string;
  reportDate: string;
  weekStart: string | null;
  topicsPlanned: string[];
  topicsCovered: string[];
  practicalWork: string | null;
  participation: string | null;
  achievements: string | null;
  challenges: string | null;
  outstanding: string | null;
  nextSteps: string | null;
  status: string;
  cohort: { name: string; code: string };
};

export default function ReportForm({
  cohorts,
}: {
  cohorts: { id: string; name: string; code: string; status: string }[];
}) {
  const router = useRouter();
  const [type, setType] = useState("DAILY");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/teaching-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: data.get("cohortId"),
          type: data.get("type"),
          date: data.get("date"),
          topicsPlanned: String(data.get("topicsPlanned") ?? ""),
          topicsCovered: String(data.get("topicsCovered") ?? ""),
          practicalWork: String(data.get("practicalWork") ?? ""),
          participation: String(data.get("participation") ?? ""),
          achievements: String(data.get("achievements") ?? ""),
          challenges: String(data.get("challenges") ?? ""),
          outstanding: String(data.get("outstanding") ?? ""),
          nextSteps: String(data.get("nextSteps") ?? ""),
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to submit the report.");
        return;
      }

      setMessage(result.message ?? "Report submitted.");
      form.reset();
      setType("DAILY");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel
      title="Submit a teaching report"
      description={
        type === "WEEKLY"
          ? "A weekly report summarises the daily reports submitted for that week."
          : "Record the teaching day while it is fresh."
      }
    >
      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "mb-4 rounded-xl border px-4 py-3 text-sm",
            isError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {message}
        </p>
      ) : null}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cohort" htmlFor="report-cohort">
            <select
              id="report-cohort"
              name="cohortId"
              required
              defaultValue=""
              className={inputClass}
            >
              <option value="" disabled>
                Select a cohort
              </option>
              {cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name} ({cohort.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Report type" htmlFor="report-type">
            <select
              id="report-type"
              name="type"
              value={type}
              onChange={(event) => setType(event.target.value)}
              className={inputClass}
            >
              <option value="DAILY">Daily report</option>
              <option value="WEEKLY">Weekly summary</option>
            </select>
          </Field>
          <Field
            label={type === "WEEKLY" ? "Any day in the week" : "Teaching date"}
            htmlFor="report-date"
          >
            <input
              id="report-date"
              name="date"
              type="date"
              required
              className={inputClass}
            />
          </Field>
          <Field label="Topics planned" htmlFor="report-planned" hint="One per line.">
            <textarea
              id="report-planned"
              name="topicsPlanned"
              rows={2}
              className={inputClass}
            />
          </Field>
        </div>

        <Field
          label="Topics covered"
          htmlFor="report-covered"
          hint="One per line. Weekly reports merge these from your daily reports."
        >
          <textarea
            id="report-covered"
            name="topicsCovered"
            rows={3}
            className={inputClass}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Practical work completed" htmlFor="report-practical">
            <textarea id="report-practical" name="practicalWork" rows={2} className={inputClass} />
          </Field>
          <Field label="Student participation" htmlFor="report-participation">
            <textarea
              id="report-participation"
              name="participation"
              rows={2}
              className={inputClass}
            />
          </Field>
          <Field label="Learning achievements" htmlFor="report-achievements">
            <textarea
              id="report-achievements"
              name="achievements"
              rows={2}
              className={inputClass}
            />
          </Field>
          <Field label="Challenges" htmlFor="report-challenges">
            <textarea
              id="report-challenges"
              name="challenges"
              rows={2}
              className={inputClass}
            />
          </Field>
          <Field label="Outstanding work" htmlFor="report-outstanding">
            <textarea
              id="report-outstanding"
              name="outstanding"
              rows={2}
              className={inputClass}
            />
          </Field>
          <Field label="Recommended next steps" htmlFor="report-next">
            <textarea id="report-next" name="nextSteps" rows={2} className={inputClass} />
          </Field>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={pending || cohorts.length === 0}>
            {pending ? "Submitting…" : "Submit report"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
