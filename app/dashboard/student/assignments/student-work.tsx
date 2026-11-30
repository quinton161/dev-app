"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FileUp,
  Paperclip,
  Upload,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  StatusBadge,
  buttonClass,
  inputClass,
} from "@/src/components/uhms/primitives";
import { Modal } from "@/src/components/uhms/modal";
import { cn } from "@/src/components/uhms/cn";

export type StudentAssignment = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  dueAt: string;
  maxScore: number;
  cohort: { name: string; code: string };
  module: { number: number; title: string } | null;
  topic: { number: number; title: string } | null;
  isOverdue: boolean;
  submission: {
    id: string;
    status: string;
    repoUrl: string | null;
    content: string | null;
    attachmentName: string | null;
    attachmentSize: number | null;
    submittedAt: string;
    grade: {
      score: number;
      maxScore: number;
      feedback: string | null;
      gradedAt: string;
    } | null;
  } | null;
};

const filters = [
  { key: "ALL", label: "All work" },
  { key: "TODO", label: "To hand in" },
  { key: "SUBMITTED", label: "Submitted" },
  { key: "GRADED", label: "Graded" },
] as const;

function formatDate(value: string, withWeekday = true) {
  return new Date(value).toLocaleDateString("en-GB", {
    ...(withWeekday ? { weekday: "short" as const } : {}),
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function kindLabel(kind: string) {
  if (kind === "WEEKLY_TEST") return "Friday test";
  if (kind === "PROJECT") return "Project";
  return "Assignment";
}

export default function StudentWork({
  assignments,
}: {
  assignments: StudentAssignment[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("ALL");
  const [selected, setSelected] = useState<StudentAssignment | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [fileLabel, setFileLabel] = useState("");

  const visible = useMemo(() => {
    switch (filter) {
      case "TODO":
        return assignments.filter((assignment) => !assignment.submission);
      case "SUBMITTED":
        return assignments.filter(
          (assignment) => assignment.submission && !assignment.submission.grade,
        );
      case "GRADED":
        return assignments.filter((assignment) => assignment.submission?.grade);
      default:
        return assignments;
    }
  }, [assignments, filter]);

  const counts = useMemo(
    () => ({
      ALL: assignments.length,
      TODO: assignments.filter((assignment) => !assignment.submission).length,
      SUBMITTED: assignments.filter(
        (assignment) => assignment.submission && !assignment.submission.grade,
      ).length,
      GRADED: assignments.filter((assignment) => assignment.submission?.grade)
        .length,
    }),
    [assignments],
  );

  function openSubmission(assignment: StudentAssignment) {
    setSelected(assignment);
    setMessage("");
    setIsError(false);
    setFileLabel("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("assignmentId", selected.id);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      data.delete("file");
    }

    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        body: data,
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save your submission.");
        return;
      }

      setMessage(result.message ?? "Submission saved.");
      setSelected(null);
      form.reset();
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface p-3 shadow-panel">
        <div
          className="flex flex-wrap rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Filter your work"
        >
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              onClick={() => setFilter(item.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                filter === item.key
                  ? "bg-white text-uhms-navy shadow-sm"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {item.label} ({counts[item.key]})
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {counts.TODO} assessment{counts.TODO === 1 ? "" : "s"} still to hand in
        </p>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={
            filter === "TODO" ? "Nothing left to hand in" : "No assessments here"
          }
          description={
            filter === "TODO"
              ? "You have submitted every assessment currently open to you."
              : "Published assignments and Friday tests for your cohorts appear here."
          }
        />
      ) : (
        <ul className="space-y-4">
          {visible.map((assignment) => {
            const submission = assignment.submission;
            const grade = submission?.grade ?? null;
            const okayStatus = grade
              ? "GRADED"
              : submission
                ? "SUBMITTED"
                : assignment.isOverdue
                  ? "OVERDUE"
                  : "PENDING";

            return (
              <li
                key={assignment.id}
                className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-950">
                        {assignment.title}
                      </h2>
                      <span className="rounded-full bg-uhms-blue-soft px-2.5 py-1 text-[11px] font-semibold text-uhms-blue">
                        {kindLabel(assignment.kind)}
                      </span>
                      <StatusBadge status={okayStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {assignment.cohort.name} ({assignment.cohort.code}) · due{" "}
                      {formatDate(assignment.dueAt)} · {assignment.maxScore} marks
                      {assignment.module
                        ? ` · Module ${assignment.module.number}`
                        : ""}
                      {assignment.topic ? ` · ${assignment.topic.title}` : ""}
                    </p>
                    {assignment.description ? (
                      <p className="mt-3 max-w-3xl text-sm leading-6 whitespace-pre-wrap text-slate-600">
                        {assignment.description}
                      </p>
                    ) : null}

                    {submission ? (
                      <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <Clock size={13} aria-hidden="true" />
                          Handed in{" "}
                          {new Date(submission.submittedAt).toLocaleString(
                            "en-GB",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </p>
                        {submission.repoUrl ? (
                          <p className="mt-1 break-all">
                            Repository:{" "}
                            <a
                              href={submission.repoUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="font-semibold text-uhms-blue hover:text-blue-800"
                            >
                              {submission.repoUrl}
                            </a>
                          </p>
                        ) : null}
                        {submission.content ? (
                          <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-slate-600">
                            {submission.content}
                          </p>
                        ) : null}
                        {submission.attachmentName ? (
                          <a
                            href={`/api/submissions/${submission.id}/attachment`}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-uhms-blue hover:text-blue-800"
                          >
                            <Paperclip size={13} aria-hidden="true" />
                            {submission.attachmentName}
                            {submission.attachmentSize
                              ? ` (${formatBytes(submission.attachmentSize)})`
                              : ""}
                          </a>
                        ) : null}
                      </div>
                    ) : null}

                    {grade ? (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                          <CheckCircle2 size={15} aria-hidden="true" />
                          {grade.score}/{grade.maxScore} (
                          {Math.round(
                            (grade.score / Math.max(1, grade.maxScore)) * 100,
                          )}
                          %)
                        </p>
                        {grade.feedback ? (
                          <p className="mt-1 text-sm whitespace-pre-wrap text-emerald-900/80">
                            {grade.feedback}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-emerald-800/70">
                            No written feedback was added.
                          </p>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {grade ? null : (
                      <button
                        type="button"
                        onClick={() => openSubmission(assignment)}
                        className={buttonClass({
                          variant: submission ? "secondary" : "primary",
                        })}
                      >
                        {submission ? (
                          <>
                            <FileUp size={16} aria-hidden="true" />
                            Update submission
                          </>
                        ) : (
                          <>
                            <Upload size={16} aria-hidden="true" />
                            Hand in work
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Submit: ${selected.title}` : "Submit work"}
        description={
          selected
            ? `${kindLabel(selected.kind)} · due ${formatDate(selected.dueAt)} · maximum ${selected.maxScore}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              type="button"
              onClick={() => setSelected(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="submission-form" disabled={pending}>
              {pending ? "Submitting…" : "Hand in work"}
            </Button>
          </>
        }
      >
        <form
          id="submission-form"
          className="space-y-4"
          onSubmit={handleSubmit}
        >
          <p className="rounded-xl bg-uhms-blue-soft px-3 py-2 text-xs leading-5 text-blue-900">
            Add at least one of: an attachment, a repository link or written
            notes. You can update your submission until it is marked.
          </p>

          <Field
            label="Repository or project link"
            htmlFor="submission-repo"
            hint="GitHub, GitLab or another URL your instructor can open."
          >
            <input
              id="submission-repo"
              name="repoUrl"
              type="url"
              maxLength={500}
              defaultValue={selected?.submission?.repoUrl ?? ""}
              className={inputClass}
              placeholder="https://github.com/you/project"
            />
          </Field>

          <Field
            label="Notes or links"
            htmlFor="submission-content"
            hint="Paste extra links, explain your approach or list what you completed."
          >
            <textarea
              id="submission-content"
              name="content"
              rows={5}
              maxLength={4000}
              defaultValue={selected?.submission?.content ?? ""}
              className={inputClass}
              placeholder="Describe your work, decisions and anything your instructor should know."
            />
          </Field>

          <Field
            label="Attachment"
            htmlFor="submission-file"
            hint={
              selected?.submission?.attachmentName
                ? `Current file: ${selected.submission.attachmentName}. Uploading a new file replaces it.`
                : "PDF, DOCX, ZIP, PNG, JPG or TXT up to 15 MB."
            }
          >
            <input
              id="submission-file"
              name="file"
              type="file"
              accept=".pdf,.docx,.zip,.png,.jpg,.jpeg,.txt"
              className={inputClass}
              onChange={(event) => {
                const file = event.target.files?.[0];
                setFileLabel(file ? file.name : "");
              }}
            />
          </Field>
          {fileLabel ? (
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Paperclip size={12} aria-hidden="true" />
              {fileLabel}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
