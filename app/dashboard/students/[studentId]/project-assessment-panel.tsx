"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { StatusBadge } from "@/src/components/uhms/primitives";
import ProjectReviewReport, {
  ProjectScopeBlock,
} from "@/src/components/uhms/project-review-report";
import type { ProjectReview } from "@/src/lib/project-review-types";

type Assessment = {
  id: string;
  repoUrl: string;
  scope: string | null;
  status: string;
  assessmentJson: ProjectReview | null;
  analysisError: string | null;
  analyzedAt: string | null;
  instructorScore: number | null;
  instructorFeedback: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export default function ProjectAssessmentPanel({
  studentId,
  canManage,
}: {
  studentId: string;
  canManage: boolean;
}) {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [analysingId, setAnalysingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function load() {
    try {
      const response = await fetch(
        `/api/project-assessments?studentId=${encodeURIComponent(studentId)}`,
      );
      if (response.ok) {
        setAssessments((await response.json()) as Assessment[]);
      }
    } catch {
      // The panel simply stays empty when the list cannot be read.
    }
  }

  useEffect(() => {
    let active = true;

    fetch(`/api/project-assessments?studentId=${encodeURIComponent(studentId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Assessment[] | null) => {
        if (active && data) {
          setAssessments(data);
        }
      })
      .catch(() => {
        // ignore
      });

    return () => {
      active = false;
    };
  }, [studentId]);

  async function handleAnalyse(assessment: Assessment) {
    setAnalysingId(assessment.id);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(
        `/api/project-assessments/${assessment.id}/analyze`,
        { method: "POST" },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to analyse the project.");
        return;
      }

      setMessage(result.message ?? "AI review updated.");
      await load();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setAnalysingId(null);
    }
  }

  return (
    <section className="glass-panel glass-sheen mb-8 rounded-3xl p-5 sm:p-6">
      <h2 className="text-xl font-bold title-gradient">Project reviews</h2>
      <p className="mt-1 text-sm text-slate-600">
        The student submits a repository with the scope it should deliver. The AI
        reads the code and reports what it found for each requirement; the
        instructor cross-checks that report and releases the final score.
      </p>

      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`mt-3 rounded-2xl p-3 text-sm backdrop-blur-md ${
            isError ? "border border-rose-200/70 bg-rose-50/70 text-rose-700" : "border border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}

      {assessments.length === 0 ? (
        <p className="glass-tile mt-4 rounded-2xl px-4 py-3 text-sm text-slate-600">
          This student has not submitted a project yet.
        </p>
      ) : (
        <ul className="mt-5 space-y-5">
          {assessments.map((assessment) => (
            <li
              key={assessment.id}
              className="glass-tile rounded-2xl p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {new Date(assessment.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  <a
                    href={assessment.repoUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-0.5 block text-sm font-semibold break-all text-blue-700 hover:text-blue-900"
                  >
                    {assessment.repoUrl}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={
                      assessment.reviewedAt ? "REVIEWED" : assessment.status
                    }
                  />
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => handleAnalyse(assessment)}
                      disabled={analysingId === assessment.id}
                      className="press rounded-2xl border border-white/80 bg-white/60 text-xs font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed inline-flex min-h-8 items-center gap-1.5 px-3 py-1.5 disabled:opacity-50"
                    >
                      <RefreshCw
                        size={12}
                        aria-hidden="true"
                        className={
                          analysingId === assessment.id
                            ? "animate-spin"
                            : undefined
                        }
                      />
                      {analysingId === assessment.id
                        ? "Analysing…"
                        : assessment.assessmentJson
                          ? "Re-run AI review"
                          : "Run AI review"}
                    </button>
                  ) : null}
                </div>
              </div>

              {assessment.scope ? (
                <div className="mt-3">
                  <ProjectScopeBlock scope={assessment.scope} />
                </div>
              ) : null}

              {assessment.assessmentJson ? (
                <div className="mt-3">
                  <ProjectReviewReport review={assessment.assessmentJson} />
                </div>
              ) : (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {assessment.analysisError
                    ? `AI review failed: ${assessment.analysisError}`
                    : "No AI review has run on this project yet."}
                </p>
              )}

              {assessment.reviewedAt ? (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                  <p className="font-semibold">
                    Approved final score: {assessment.instructorScore ?? "—"}/100
                  </p>
                  {assessment.instructorFeedback ? (
                    <p className="mt-1 whitespace-pre-wrap">
                      {assessment.instructorFeedback}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
