"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/src/components/uhms/primitives";

export type TeachingPlanItemData = {
  id: string;
  date: string;
  title: string;
  objectives: string[];
  activities: string[];
  status: string;
  assessmentJson?: unknown;
};

export type TeachingPlanData = {
  id: string;
  title: string;
  weekStart: string;
  status: string;
  cohort: { id: string; name: string; code: string };
  curriculum: { id: string; name: string; code: string } | null;
  items: TeachingPlanItemData[];
};

export default function TeachingPlansWorkspace({
  cohorts,
  curricula,
  plans,
  canManage,
  canApprove,
}: {
  cohorts: { id: string; name: string; code: string }[];
  curricula: { id: string; name: string; code: string; type: string }[];
  plans: TeachingPlanData[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingAssessmentFor, setGeneratingAssessmentFor] = useState<string | null>(
    null,
  );
  const [approvingPlanId, setApprovingPlanId] = useState<string | null>(null);

  async function handleApproval(planId: string, status: "APPROVED" | "DRAFT") {
    setMessage("");
    setIsError(false);
    setApprovingPlanId(planId);

    try {
      const response = await fetch(`/api/teaching-plans/${planId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update the teaching plan.");
        return;
      }

      setMessage(result.message ?? "Teaching plan updated.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setApprovingPlanId(null);
    }
  }

  async function handleGenerateAssessment(planId: string) {
    setMessage("");
    setIsError(false);
    setGeneratingAssessmentFor(planId);

    try {
      const response = await fetch(
        `/api/teaching-plans/${planId}/assessment`,
        { method: "POST" },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to generate the assessment.");
        return;
      }

      setMessage(result.message ?? "Assessment generated.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setGeneratingAssessmentFor(null);
    }
  }

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setMessage("");
    setIsError(false);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/teaching-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: data.get("cohortId"),
          curriculumId: data.get("curriculumId"),
          weekStart: data.get("weekStart"),
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to generate the teaching plan.");
        return;
      }

      setMessage(result.message ?? "Teaching plan generated.");
      form.reset();
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="space-y-8">
      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`rounded-lg p-3 text-sm ${
            isError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
          }`}
        >
          {message}
        </p>
      )}

      {canManage && (
        <section className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-950">
            Generate a weekly teaching plan draft
          </h2>
          <p className="mb-5 mt-2 text-sm text-slate-600">
            AI will create daily lessons (Mon-Thu) and a Friday assessment slot
            from the selected curriculum. The result is a draft only; approval
            and publishing are not available yet.
          </p>
          <form
            className="grid gap-4 md:grid-cols-3"
            onSubmit={handleGenerate}
          >
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Cohort
              <select name="cohortId" className={inputClass} required>
                <option value="">Select a cohort</option>
                {cohorts.map((cohort) => (
                  <option key={cohort.id} value={cohort.id}>
                    {cohort.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Curriculum
              <select name="curriculumId" className={inputClass} required>
                <option value="">Select a curriculum</option>
                {curricula.map((curriculum) => (
                  <option key={curriculum.id} value={curriculum.id}>
                    {curriculum.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Week start (Monday)
              <input
                name="weekStart"
                type="date"
                className={inputClass}
                required
              />
            </label>
            <button
              type="submit"
              disabled={isGenerating}
              className="w-fit rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 md:col-span-3"
            >
              {isGenerating ? "Generating..." : "Generate plan"}
            </button>
          </form>
        </section>
      )}

      {plans.length === 0 ? (
        <section className="rounded-xl bg-white p-8 text-center text-slate-600 shadow-sm">
          No teaching plans yet. Generate the first one above.
        </section>
      ) : (
        plans.map((plan) => (
          <section
            key={plan.id}
            className="overflow-hidden rounded-xl bg-white shadow-sm"
          >
            <header className="border-b border-slate-200 p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-950">{plan.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {plan.cohort.name} ({plan.cohort.code}) ·{" "}
                    {plan.curriculum?.name ?? "No curriculum"}
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={plan.status} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canApprove ? (
                    <button
                      type="button"
                      disabled={approvingPlanId === plan.id}
                      onClick={() =>
                        void handleApproval(
                          plan.id,
                          plan.status === "APPROVED" ? "DRAFT" : "APPROVED",
                        )
                      }
                      className={
                        plan.status === "APPROVED"
                          ? "rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          : "rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                      }
                    >
                      {approvingPlanId === plan.id
                        ? "Saving..."
                        : plan.status === "APPROVED"
                          ? "Withdraw approval"
                          : "Approve plan"}
                    </button>
                  ) : null}
                  {canManage && (
                    <button
                      type="button"
                      disabled={generatingAssessmentFor === plan.id}
                      onClick={() => void handleGenerateAssessment(plan.id)}
                      className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {generatingAssessmentFor === plan.id
                        ? "Generating..."
                        : "Generate Friday assessment"}
                    </button>
                  )}
                </div>
              </div>
            </header>
            <div className="divide-y divide-slate-100 p-6">
              {plan.items.map((item) => (
                <article key={item.id} className="py-4">
                  <h3 className="font-semibold text-slate-950">
                    {new Date(item.date).toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    - {item.title}
                  </h3>
                  {item.objectives.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Objectives
                      </p>
                      <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                        {item.objectives.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {item.activities.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Activities
                      </p>
                      <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                        {item.activities.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              ))}
              {plan.items.some((item) => item.assessmentJson) && (
                <div className="border-t border-slate-200 p-6">
                  <h3 className="text-lg font-bold text-slate-950">
                    Friday assessment
                  </h3>
                  {plan.items
                    .filter((item) => item.assessmentJson)
                    .map((item) => {
                      const assessment = item.assessmentJson as {
                        questions?: Array<{
                          number: number;
                          type: string;
                          question: string;
                          options?: string[];
                          points?: number;
                        }>;
                        totalPoints?: number;
                      };
                      return (
                        <div key={item.id} className="mt-3 space-y-3">
                          {assessment.questions?.map((q) => (
                            <div
                              key={q.number}
                              className="rounded-lg border border-slate-200 p-4"
                            >
                              <p className="font-semibold text-slate-950">
                                {q.number}. {q.question}{" "}
                                <span className="text-xs text-slate-500">
                                  ({q.type}, {q.points ?? 0} pts)
                                </span>
                              </p>
                              {q.options && (
                                <ul className="mt-2 list-inside list-disc text-sm text-slate-700">
                                  {q.options.map((opt, i) => (
                                    <li key={i}>{opt}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                          {assessment.totalPoints !== undefined && (
                            <p className="text-sm font-semibold text-slate-700">
                              Total points: {assessment.totalPoints}
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}