"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardCheck,
  Code2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  StatusBadge,
  buttonClass,
  inputClass,
} from "@/src/components/uhms/primitives";
import { Modal } from "@/src/components/uhms/modal";
import { cn } from "@/src/components/uhms/cn";
import ProjectReviewReport, {
  ProjectScopeBlock,
} from "@/src/components/uhms/project-review-report";
import type { ProjectReview } from "@/src/lib/project-review-types";

export type MarkableSubmission = {
  id: string;
  status: string;
  submittedAt: string;
  repoUrl: string | null;
  content: string | null;
  student: { id: string; studentCode: string; name: string };
  assignment: {
    id: string;
    title: string;
    kind: string;
    maxScore: number;
    cohort: { name: string; code: string };
  };
  grade: {
    score: number;
    maxScore: number;
    feedback: string | null;
    gradedAt: string;
  } | null;
};

export type ReviewableProject = {
  id: string;
  repoUrl: string;
  status: string;
  createdAt: string;
  student: { id: string; studentCode: string; name: string };
  cohort: { name: string; code: string } | null;
  scope: string | null;
  scopeRequirements: string[];
  analysisError: string | null;
  analyzedAt: string | null;
  assessment: ProjectReview | null;
  instructorScore: number | null;
  instructorFeedback: string | null;
  overrideReason: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
};

export default function MarkingWorkspace({
  submissions,
  projects,
  initialTab = "submissions",
  initialSubmission,
}: {
  submissions: MarkableSubmission[];
  projects: ReviewableProject[];
  initialTab?: "submissions" | "projects";
  initialSubmission?: MarkableSubmission;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"submissions" | "projects">(initialTab);
  const [selected, setSelected] = useState<MarkableSubmission | null>(initialSubmission ?? null);
  const [project, setProject] = useState<ReviewableProject | null>(null);
  const [score, setScore] = useState(initialSubmission?.grade ? String(initialSubmission.grade.score) : "");
  const [instructorScore, setInstructorScore] = useState("");
  const [pending, setPending] = useState(false);
  const [analysingId, setAnalysingId] = useState<string | null>(null);
  const [scopeDrafts, setScopeDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const ungraded = submissions.filter((submission) => !submission.grade);

  function openSubmission(submission: MarkableSubmission) {
    setSelected(submission);
    setScore(submission.grade ? String(submission.grade.score) : "");
    setMessage("");
    setIsError(false);
  }

  function openProject(item: ReviewableProject) {
    setProject(item);
    setInstructorScore(
      item.instructorScore !== null
        ? String(item.instructorScore)
        : item.assessment?.overallScore !== undefined
          ? String(item.assessment.overallScore)
          : "",
    );
    setMessage("");
    setIsError(false);
  }

  async function handleGrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/submissions/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          score: data.get("score"),
          feedback: String(data.get("feedback") ?? "").trim() || undefined,
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save the mark.");
        return;
      }

      setMessage(result.message ?? "Mark saved.");
      setSelected(null);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleAnalyse(item: ReviewableProject, scope?: string) {
    setAnalysingId(item.id);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(
        `/api/project-assessments/${item.id}/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(scope ? { scope } : {}),
        },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to analyse the project.");
        return;
      }

      setMessage(result.message ?? "AI review updated.");
      setProject(null);
      setScopeDrafts((drafts) => {
        const next = { ...drafts };
        delete next[item.id];
        return next;
      });
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setAnalysingId(null);
    }
  }

  async function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project) return;

    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/project-assessments/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructorScore: data.get("instructorScore"),
          instructorFeedback: data.get("instructorFeedback"),
          overrideReason: String(data.get("overrideReason") ?? "").trim() || undefined,
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save the review.");
        return;
      }

      setMessage(result.message ?? "Review saved.");
      setProject(null);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const aiScore = project?.assessment?.overallScore ?? null;
  const parsedScore = Number(instructorScore);
  const scoreDiffers =
    aiScore !== null && instructorScore !== "" && !Number.isNaN(parsedScore) && parsedScore !== aiScore;

  return (
    <div className="space-y-4">
      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            isError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 glass-panel glass-sheen rounded-3xl p-3">
        <div className="glass-inset flex rounded-xl p-1" role="tablist" aria-label="Marking view">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "submissions"}
            onClick={() => setTab("submissions")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              tab === "submissions"
                ? "glass-strong text-uhms-navy"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            Submissions ({ungraded.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "projects"}
            onClick={() => setTab("projects")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              tab === "projects"
                ? "glass-strong text-uhms-navy"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            GitHub projects ({projects.length})
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {ungraded.length} submission{ungraded.length === 1 ? "" : "s"} still to mark
        </p>
      </div>

      {tab === "submissions" ? (
        <section className="glass-panel glass-sheen rounded-3xl">
          <div className="border-b border-white/50 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Student submissions</h2>
            <p className="mt-1 text-sm text-slate-600">
              Ungraded work first. Scores above zero are saved with your feedback.
            </p>
          </div>
          <div className="px-5 py-5 sm:px-6">
            <DataTable
              caption="Student submissions"
              rows={submissions}
              getRowKey={(row) => row.id}
              empty={
                <EmptyState
                  icon={ClipboardCheck}
                  title="Nothing submitted yet"
                  description="Student submissions for your cohorts appear here once work is handed in."
                />
              }
              columns={[
                {
                  key: "student",
                  header: "Student",
                  cell: (row) => (
                    <Link
                      href={`/dashboard/students/${row.student.id}`}
                      className="font-semibold text-slate-900 hover:text-uhms-blue"
                    >
                      {row.student.name}
                      <span className="mt-0.5 block text-xs font-normal text-slate-500">
                        {row.student.studentCode}
                      </span>
                    </Link>
                  ),
                },
                {
                  key: "assignment",
                  header: "Assessment",
                  cell: (row) => (
                    <>
                      <span className="text-slate-800">{row.assignment.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {row.assignment.kind === "WEEKLY_TEST"
                          ? "Weekly test"
                          : row.assignment.kind === "PROJECT"
                            ? "Project"
                            : "Assignment"}{" "}
                        · {row.assignment.cohort.code}
                      </span>
                    </>
                  ),
                },
                {
                  key: "submitted",
                  header: "Submitted",
                  cell: (row) => (
                    <span className="whitespace-nowrap text-slate-600">
                      {new Date(row.submittedAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  cell: (row) => <StatusBadge status={row.grade ? "GRADED" : row.status} />,
                },
                {
                  key: "score",
                  header: "Score",
                  align: "right",
                  cell: (row) => (
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {row.grade ? `${row.grade.score}/${row.grade.maxScore}` : "—"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "",
                  align: "right",
                  cell: (row) => (
                    <div className="flex items-center justify-end gap-2">
                      {row.repoUrl ? (
                        <a
                          href={row.repoUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-uhms-blue hover:text-blue-800"
                        >
                          Repo
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openSubmission(row)}
                        className={buttonClass({
                          variant: row.grade ? "ghost" : "primary",
                          size: "sm",
                        })}
                      >
                        {row.grade ? "Edit mark" : "Mark"}
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {projects.length === 0 ? (
            <EmptyState
              icon={Code2}
              title="No project assessments"
              description="AI GitHub project reviews for your students appear here."
            />
          ) : (
            projects.map((item) => (
              <section
                key={item.id}
                className="glass-panel glass-sheen rounded-3xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{item.student.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.student.studentCode} · {item.cohort?.name ?? "No cohort"} · submitted{" "}
                      {new Date(item.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {item.reviewedBy && item.reviewedAt
                        ? ` · reviewed by ${item.reviewedBy}`
                        : ""}
                    </p>
                    <a
                      href={item.repoUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-uhms-blue hover:text-blue-800"
                    >
                      {item.repoUrl}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.reviewedAt ? "REVIEWED" : item.status} />
                    <button
                      type="button"
                      onClick={() => handleAnalyse(item)}
                      disabled={analysingId === item.id}
                      className={buttonClass({ variant: "ghost", size: "sm" })}
                    >
                      <RefreshCw
                        size={12}
                        aria-hidden="true"
                        className={
                          analysingId === item.id ? "animate-spin" : undefined
                        }
                      />
                      {analysingId === item.id
                        ? "Analysing…"
                        : item.assessment
                          ? "Re-run AI"
                          : "Run AI review"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openProject(item)}
                      className={buttonClass({
                        variant: item.reviewedAt ? "secondary" : "primary",
                        size: "sm",
                      })}
                    >
                      {item.reviewedAt ? "Update review" : "Cross-check & approve"}
                    </button>
                  </div>
                </div>

                {item.scope ? (
                  <div className="mt-4">
                    <ProjectScopeBlock scope={item.scope} />
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-sm font-semibold text-amber-950">
                      No project scope was submitted
                    </p>
                    <p className="mt-1 text-xs leading-5 text-amber-900">
                      There is nothing to check the code against yet. Record what
                      this project is meant to deliver, then run the AI review.
                    </p>
                    <textarea
                      rows={3}
                      value={scopeDrafts[item.id] ?? ""}
                      onChange={(event) =>
                        setScopeDrafts((drafts) => ({
                          ...drafts,
                          [item.id]: event.target.value,
                        }))
                      }
                      placeholder="What the project does, its main features and the data it stores."
                      className={cn(inputClass, "mt-2 bg-white/70")}
                    />
                    <button
                      type="button"
                      onClick={() => handleAnalyse(item, scopeDrafts[item.id])}
                      disabled={
                        analysingId === item.id ||
                        !(scopeDrafts[item.id] ?? "").trim()
                      }
                      className={cn(
                        buttonClass({ variant: "primary", size: "sm" }),
                        "mt-2",
                      )}
                    >
                      <RefreshCw
                        size={12}
                        aria-hidden="true"
                        className={
                          analysingId === item.id ? "animate-spin" : undefined
                        }
                      />
                      {analysingId === item.id
                        ? "Analysing…"
                        : "Save scope & run AI review"}
                    </button>
                  </div>
                )}

                {item.assessment ? (
                  <div className="mt-4">
                    <ProjectReviewReport review={item.assessment} />
                  </div>
                ) : item.analysisError ? (
                  <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
                    AI review failed: {item.analysisError}
                  </p>
                ) : (
                  <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    No AI review has run on this project yet. Run it to check the
                    code against the student&apos;s scope.
                  </p>
                )}

                {item.instructorScore !== null ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    <p className="font-semibold">
                      Your final score: {item.instructorScore}/100
                    </p>
                    {item.instructorFeedback ? <p className="mt-1">{item.instructorFeedback}</p> : null}
                    {item.overrideReason ? (
                      <p className="mt-1 text-xs">Override reason: {item.overrideReason}</p>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ))
          )}
        </div>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Mark: ${selected.assignment.title}` : "Mark submission"}
        description={
          selected
            ? `${selected.student.name} · ${selected.assignment.cohort.name} · maximum ${selected.assignment.maxScore}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" form="grade-form" disabled={pending}>
              {pending ? "Saving…" : "Save mark"}
            </Button>
          </>
        }
      >
        <form id="grade-form" className="space-y-4" onSubmit={handleGrade}>
          {selected?.content ? (
            <div className="glass-tile rounded-2xl p-3 text-sm whitespace-pre-wrap text-slate-700">
              {selected.content}
            </div>
          ) : null}
          <Field
            label="Score"
            htmlFor="grade-score"
            hint={selected ? `Out of ${selected.assignment.maxScore}` : undefined}
          >
            <input
              id="grade-score"
              name="score"
              type="number"
              min={0}
              max={selected?.assignment.maxScore ?? 100}
              step="0.5"
              required
              value={score}
              onChange={(event) => setScore(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Feedback for the student" htmlFor="grade-feedback">
            <textarea
              id="grade-feedback"
              name="feedback"
              rows={4}
              className={inputClass}
              defaultValue={selected?.grade?.feedback ?? ""}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={project !== null}
        onClose={() => setProject(null)}
        size="lg"
        title={project ? `Cross-check: ${project.student.name}` : "Review project"}
        description={
          project
            ? `AI scope match ${
                project.assessment?.scopeMatch === null ||
                project.assessment?.scopeMatch === undefined
                  ? "not available"
                  : `${project.assessment.scopeMatch}%`
              } · AI score ${
                aiScore === null ? "not available" : `${aiScore}/100`
              }. Check the evidence against the repository, then approve the score the student will see.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setProject(null)}>
              Cancel
            </Button>
            <Button type="submit" form="review-form" disabled={pending}>
              {pending ? "Releasing…" : "Approve & release score"}
            </Button>
          </>
        }
      >
        {project?.scope ? <ProjectScopeBlock scope={project.scope} /> : null}
        {project?.assessment ? (
          <div className="glass-tile mt-3 max-h-80 overflow-y-auto rounded-2xl p-3">
            <ProjectReviewReport review={project.assessment} />
          </div>
        ) : null}
        {project?.analysisError ? (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
            AI review failed: {project.analysisError}
          </p>
        ) : null}
        <form
          id="review-form"
          className="mt-4 space-y-4"
          onSubmit={handleReview}
        >
          <Field label="Final score (0–100)" htmlFor="review-score">
            <input
              id="review-score"
              name="instructorScore"
              type="number"
              min={0}
              max={100}
              required
              value={instructorScore}
              onChange={(event) => setInstructorScore(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Feedback" htmlFor="review-feedback">
            <textarea
              id="review-feedback"
              name="instructorFeedback"
              rows={4}
              required
              minLength={3}
              className={inputClass}
              defaultValue={project?.instructorFeedback ?? ""}
            />
          </Field>
          <Field
            label="Reason for overriding the AI score"
            htmlFor="review-override"
            hint={
              scoreDiffers
                ? "Required because your score differs from the AI recommendation."
                : "Only needed when your score differs from the AI recommendation."
            }
          >
            <textarea
              id="review-override"
              name="overrideReason"
              rows={2}
              required={scoreDiffers}
              className={inputClass}
              defaultValue={project?.overrideReason ?? ""}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
