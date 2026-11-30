"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { cn } from "@/src/components/uhms/cn";
import {
  EmptyState,
  Field,
  Panel,
  StatusBadge,
  buttonClass,
  inputClass,
} from "@/src/components/uhms/primitives";
import type {
  PlannedLesson,
  StoredLessonPlanReview,
} from "@/src/lib/lesson-plan-draft";
import { deriveLessonDates } from "@/src/lib/lesson-plan-dates";

type UploadSummary = {
  id: string;
  originalName: string;
  status: string;
  version: number;
  weekStart: string | null;
  timeZone: string | null;
  createdAt: string;
  extractedAt: string | null;
  publishedAt: string | null;
  errorMessage: string | null;
  planId: string | null;
  cohort: { id: string; name: string; code: string } | null;
  curriculum: { id: string; name: string; code: string } | null;
};

type PublishResult = {
  message: string;
  planId: string;
  created: number;
  updated: number;
  removed: number;
  retained: number;
};

type Phase = "idle" | "uploading" | "analyzing" | "saving" | "publishing";

function timeValue(minutes: number | null) {
  if (minutes === null) {
    return "";
  }

  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
    minutes % 60,
  ).padStart(2, "0")}`;
}

function parseMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null;
}

function timeLabel(minutes: number | null) {
  return minutes === null ? "Time not stated" : timeValue(minutes);
}

function linesToList(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function LessonPlanWorkspace({
  cohorts,
  curricula,
  timeZones,
  viewerTimeZone,
  initialUploads,
  initialReviews,
}: {
  cohorts: Array<{ id: string; name: string; code: string; timeZone: string }>;
  curricula: Array<{ id: string; name: string; code: string; type: string }>;
  timeZones: string[];
  viewerTimeZone: string;
  initialUploads: UploadSummary[];
  initialReviews: Record<string, StoredLessonPlanReview | null>;
}) {
  const router = useRouter();
  const [uploads, setUploads] = useState(initialUploads);
  const [reviews, setReviews] = useState(initialReviews);
  const [review, setReview] = useState<StoredLessonPlanReview | null>(null);
  const [reviewUploadId, setReviewUploadId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null);

  const [cohortId, setCohortId] = useState(cohorts[0]?.id ?? "");
  const [curriculumId, setCurriculumId] = useState(curricula[0]?.id ?? "");
  const [weekStart, setWeekStart] = useState("");
  const [timeZone, setTimeZone] = useState(
    cohorts[0]?.timeZone ?? viewerTimeZone,
  );
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");

  const busy = phase !== "idle";
  const lessons = review?.lessons ?? [];
  const blockingConflicts =
    review?.conflicts.filter((conflict) => conflict.severity === "error") ?? [];
  const warningConflicts =
    review?.conflicts.filter((conflict) => conflict.severity === "warning") ?? [];
  const missingDates = lessons.filter((lesson) => !lesson.date).length;
  const unmatched =
    review?.matches.filter((match) => match === null).length ?? 0;

  function selectCohort(id: string) {
    setCohortId(id);
    const cohort = cohorts.find((entry) => entry.id === id);
    if (cohort) {
      setTimeZone(cohort.timeZone);
    }
  }

  async function runAnalysis(uploadId: string) {
    setPhase("analyzing");
    setError("");
    setMessage("");
    setPublishResult(null);

    try {
      const response = await fetch(
        `/api/lesson-plans/uploads/${uploadId}/analyze`,
        { method: "POST" },
      );
      const payload = (await response.json()) as {
        message?: string;
        review?: StoredLessonPlanReview;
      };

      if (!response.ok || !payload.review) {
        setError(payload.message ?? "Unable to analyse this lesson plan.");
        setUploads((current) =>
          current.map((upload) =>
            upload.id === uploadId
              ? { ...upload, status: "FAILED", errorMessage: payload.message ?? null }
              : upload,
          ),
        );
        return;
      }

      setReview(payload.review);
      setReviews((current) => ({ ...current, [uploadId]: payload.review! }));
      setReviewUploadId(uploadId);
      setUploads((current) =>
        current.map((upload) =>
          upload.id === uploadId
            ? {
                ...upload,
                status: "REVIEW_READY",
                extractedAt: new Date().toISOString(),
                errorMessage: null,
              }
            : upload,
        ),
      );
      setMessage(payload.message ?? "Lesson plan analysed.");
    } catch {
      setError("Unable to connect to the server. Please retry.");
    } finally {
      setPhase("idle");
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPublishResult(null);

    if (!file) {
      setError("Choose a PDF, DOCX, TXT or Markdown lesson plan first.");
      return;
    }

    if (!cohortId || !curriculumId) {
      setError("Choose the cohort and curriculum for this plan.");
      return;
    }

    setPhase("uploading");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cohortId", cohortId);
      formData.append("curriculumId", curriculumId);
      formData.append("weekStart", weekStart);
      formData.append("timeZone", timeZone);

      const response = await fetch("/api/lesson-plans/uploads", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        message?: string;
        upload?: {
          id: string;
          originalName: string;
          version: number;
          status: string;
          cohortId: string;
          curriculumId: string;
          timeZone: string;
          weekStart: string | null;
          createdAt: string;
        };
      };

      if (!response.ok || !payload.upload) {
        setError(payload.message ?? "Unable to upload the lesson plan.");
        return;
      }

      const cohort = cohorts.find((entry) => entry.id === cohortId);
      const curriculum = curricula.find((entry) => entry.id === curriculumId);
      const summary: UploadSummary = {
        id: payload.upload.id,
        originalName: payload.upload.originalName,
        status: "UPLOADED",
        version: payload.upload.version,
        weekStart: weekStart || null,
        timeZone: payload.upload.timeZone,
        createdAt: payload.upload.createdAt,
        extractedAt: null,
        publishedAt: null,
        errorMessage: null,
        planId: null,
        cohort: cohort
          ? { id: cohort.id, name: cohort.name, code: cohort.code }
          : null,
        curriculum: curriculum
          ? { id: curriculum.id, name: curriculum.name, code: curriculum.code }
          : null,
      };

      setUploads((current) => [summary, ...current]);
      setFile(null);
      setFileName("");
      setMessage(payload.message ?? "Uploaded.");

      await runAnalysis(payload.upload.id);
    } catch {
      setError("Unable to connect to the server. Please retry.");
      setPhase("idle");
    }
  }

  function openReview(uploadId: string) {
    const stored = reviews[uploadId];
    setError("");
    setMessage("");

    if (stored) {
      setReview(stored);
      setReviewUploadId(uploadId);
      setPublishResult(null);
      return;
    }

    void runAnalysis(uploadId);
  }

  function patchLesson(index: number, changes: Partial<PlannedLesson>) {
    setReview((current) =>
      current
        ? {
            ...current,
            lessons: current.lessons.map((lesson, position) =>
              position === index ? { ...lesson, ...changes } : lesson,
            ),
          }
        : current,
    );
  }

  function removeLesson(index: number) {
    setReview((current) =>
      current
        ? {
            ...current,
            lessons: current.lessons.filter((_, position) => position !== index),
          }
        : current,
    );
  }

  function addLesson() {
    setReview((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        lessons: [
          ...current.lessons,
          {
            date: null,
            dateSource: "missing",
            dayLabel: null,
            weekNumber: null,
            startTime: null,
            endTime: null,
            startMinutes: null,
            endMinutes: null,
            title: "New lesson",
            topic: null,
            moduleNumber: null,
            objectives: [],
            activities: [],
            resources: [],
            assignments: [],
            assessments: [],
            achievements: [],
            isAssessment: false,
            sourceQuote: "Added by the instructor.",
          },
        ],
      };
    });
  }

  async function saveDraft(showMessage = true) {
    if (!review || !reviewUploadId) {
      return false;
    }

    setPhase("saving");
    setError("");

    try {
      const response = await fetch(
        `/api/lesson-plans/uploads/${reviewUploadId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessons: review.lessons,
            weekStart: review.weekStart,
            timeZone: review.timeZone ?? timeZone,
            notes: review.notes,
          }),
        },
      );
      const payload = (await response.json()) as {
        message?: string;
        review?: StoredLessonPlanReview;
      };

      if (!response.ok || !payload.review) {
        setError(payload.message ?? "Unable to save this draft.");
        return false;
      }

      setReview(payload.review);
      setReviews((current) => ({ ...current, [reviewUploadId]: payload.review! }));
      if (showMessage) {
        setMessage(payload.message ?? "Draft saved.");
      }
      return true;
    } catch {
      setError("Unable to connect to the server. Please retry.");
      return false;
    } finally {
      setPhase("idle");
    }
  }

  async function publish() {
    if (!review || !reviewUploadId) {
      return;
    }

    setPhase("publishing");
    setError("");

    try {
      const response = await fetch(
        `/api/lesson-plans/uploads/${reviewUploadId}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessons: review.lessons,
            weekStart: review.weekStart,
            timeZone: review.timeZone ?? timeZone,
            confirmTimeZone: true,
            notes: review.notes,
          }),
        },
      );
      const payload = (await response.json()) as {
        message?: string;
        planId?: string;
        created?: number;
        updated?: number;
        removed?: number;
        retained?: number;
        conflicts?: StoredLessonPlanReview["conflicts"];
      };

      if (!response.ok || !payload.planId) {
        if (payload.conflicts) {
          setReview((current) =>
            current ? { ...current, conflicts: payload.conflicts! } : current,
          );
        }
        setError(payload.message ?? "Unable to publish this calendar.");
        return;
      }

      setPublishResult({
        message: payload.message ?? "Calendar published.",
        planId: payload.planId,
        created: payload.created ?? 0,
        updated: payload.updated ?? 0,
        removed: payload.removed ?? 0,
        retained: payload.retained ?? 0,
      });
      setUploads((current) =>
        current.map((upload) =>
          upload.id === reviewUploadId
            ? {
                ...upload,
                status: "PUBLISHED",
                planId: payload.planId!,
                publishedAt: new Date().toISOString(),
              }
            : upload,
        ),
      );
      setReview(null);
      setReviewUploadId(null);
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please retry.");
    } finally {
      setPhase("idle");
    }
  }

  return (
    <div className="space-y-6">
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-900">
          {message}
        </p>
      ) : null}

      {publishResult ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 ring-1 ring-emerald-200">
              <CheckCircle2 size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold text-emerald-900">
                Calendar published
              </h2>
              <p className="mt-1 text-sm leading-6 text-emerald-800">
                {publishResult.message} Instructors, students and administrators
                now read the same approved schedule.
              </p>
              <p className="mt-2 text-xs text-emerald-800">
                {publishResult.created} added · {publishResult.updated} updated ·{" "}
                {publishResult.removed} removed
                {publishResult.retained > 0
                  ? ` · ${publishResult.retained} delivered lesson(s) kept`
                  : ""}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/dashboard/calendar"
                  className={buttonClass({ size: "sm" })}
                >
                  <CalendarDays size={14} aria-hidden="true" />
                  Open the learning calendar
                </Link>
                <button
                  type="button"
                  onClick={() => setPublishResult(null)}
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                >
                  Upload another plan
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <Panel
        title="1 · Upload the teaching plan"
        description="PDF, DOCX, TXT or Markdown. The document is stored privately and only its text is sent for analysis."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cohort" htmlFor="plan-cohort">
              <select
                id="plan-cohort"
                value={cohortId}
                onChange={(event) => selectCohort(event.target.value)}
                className={inputClass}
                required
              >
                {cohorts.length === 0 ? (
                  <option value="">No cohorts assigned</option>
                ) : null}
                {cohorts.map((cohort) => (
                  <option key={cohort.id} value={cohort.id}>
                    {cohort.name} ({cohort.code})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Curriculum" htmlFor="plan-curriculum">
              <select
                id="plan-curriculum"
                value={curriculumId}
                onChange={(event) => setCurriculumId(event.target.value)}
                className={inputClass}
                required
              >
                {curricula.length === 0 ? (
                  <option value="">No active curriculum</option>
                ) : null}
                {curricula.map((curriculum) => (
                  <option key={curriculum.id} value={curriculum.id}>
                    {curriculum.name} ({curriculum.code})
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Teaching week starts"
              htmlFor="plan-week"
              hint="Optional. Use it when the document only names weekdays."
            >
              <input
                id="plan-week"
                type="date"
                value={weekStart}
                onChange={(event) => setWeekStart(event.target.value)}
                className={inputClass}
              />
            </Field>

            <Field
              label="Teaching time zone"
              htmlFor="plan-timezone"
              hint="Lesson times are interpreted in this zone and stored as UTC."
            >
              <select
                id="plan-timezone"
                value={timeZone}
                onChange={(event) => setTimeZone(event.target.value)}
                className={inputClass}
              >
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <label
              htmlFor="plan-file"
              className="block text-sm font-medium text-slate-700"
            >
              Lesson plan document
            </label>
            <label
              htmlFor="plan-file"
              className={cn(
                "mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition",
                file
                  ? "border-uhms-blue bg-uhms-blue-soft/40"
                  : "border-slate-300 bg-slate-50/70 hover:border-uhms-blue hover:bg-blue-50/40",
              )}
            >
              <Upload
                aria-hidden="true"
                className="mb-2 text-uhms-blue"
                size={22}
              />
              <span className="text-sm font-semibold text-slate-900">
                {fileName || "Drop your document here or browse"}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Example: Software Development – Week 1 Teaching Plan.docx · up to
                20 MB
              </span>
            </label>
            <input
              id="plan-file"
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="sr-only"
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                setFile(selected);
                setFileName(selected?.name ?? "");
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || !file || cohorts.length === 0}
              className={buttonClass()}
            >
              {phase === "uploading" || phase === "analyzing" ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={16} aria-hidden="true" />
              )}
              {phase === "uploading"
                ? "Uploading..."
                : phase === "analyzing"
                  ? "Reading your document..."
                  : "Upload and analyse"}
            </button>
            {phase === "analyzing" ? (
              <p className="text-xs text-slate-500">
                Extracting topics, sessions and objectives. This can take up to a
                minute.
              </p>
            ) : null}
          </div>
        </form>
      </Panel>

      {review ? (
        <Panel
          title="2 · Review the proposed calendar"
          description="Correct anything the document left unclear. Dates, times and objectives are never invented by the system."
          actions={
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <StatusBadge status="REVIEW_READY" />
              <span>Times in {review.timeZone ?? timeZone}</span>
            </div>
          }
        >
          <div className="space-y-4">
            {review.assumedWeekStart || review.assumedTimeZone ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <Info size={15} aria-hidden="true" />
                  Confirm what the document did not state
                </p>
                {review.assumedWeekStart ? (
                  <Field
                    label="Teaching week start"
                    htmlFor="review-week"
                    hint="The document did not state a week start, so weekday names need a date."
                  >
                    <input
                      id="review-week"
                      type="date"
                      value={review.weekStart ?? ""}
                      onChange={(event) => {
                        const nextWeekStart = event.target.value || null;
                        setReview((current) =>
                          current
                            ? {
                                ...current,
                                weekStart: nextWeekStart,
                                assumedWeekStart: false,
                                lessons: deriveLessonDates(
                                  current.lessons,
                                  nextWeekStart,
                                ),
                              }
                            : current,
                        );
                      }}
                      className={cn(inputClass, "bg-white")}
                    />
                  </Field>
                ) : null}
                {review.assumedTimeZone ? (
                  <Field
                    label="Teaching time zone"
                    htmlFor="review-timezone"
                    hint={`The document did not state a time zone. The cohort's zone (${timeZone}) was used.`}
                  >
                    <select
                      id="review-timezone"
                      value={review.timeZone ?? timeZone}
                      onChange={(event) =>
                        setReview((current) =>
                          current
                            ? { ...current, timeZone: event.target.value }
                            : current,
                        )
                      }
                      className={cn(inputClass, "bg-white")}
                    >
                      {timeZones.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
                <p className="text-xs text-amber-900/80">
                  Publishing confirms that you checked these assumptions. Your own
                  display is {viewerTimeZone}; lesson times do not move when a
                  display zone changes.
                </p>
              </div>
            ) : null}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Lessons extracted", value: lessons.length },
              {
                label: "Weekly assessments",
                value: lessons.filter((lesson) => lesson.isAssessment).length,
              },
              {
                label: "Curriculum unmatched",
                value: unmatched,
              },
              {
                label: "Conflicts",
                value: blockingConflicts.length,
                detail: `${warningConflicts.length} warning(s)`,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-hairline bg-slate-50/60 px-4 py-3"
              >
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums">
                  {item.value}
                </p>
                {"detail" in item && item.detail ? (
                  <p className="text-[11px] text-slate-500">{item.detail}</p>
                ) : null}
              </div>
            ))}
          </div>

          {review.diff ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-sm text-blue-900">
              <p className="font-semibold">Changes against the published plan</p>
              <p className="mt-1">
                {review.diff.added} added · {review.diff.changed} changed ·{" "}
                {review.diff.removed} removed · {review.diff.unchanged} unchanged.
                Publishing updates existing lessons instead of duplicating them.
              </p>
            </div>
          ) : null}

          {review.notes.length > 0 ? (
            <div className="rounded-xl border border-hairline bg-white p-4">
              <p className="text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">
                Notes from the document
              </p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
                {review.notes.map((note, index) => (
                  <li key={`${note}-${index}`}>{note}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {review.conflicts.length > 0 ? (
            <ul className="space-y-2">
              {review.conflicts.map((conflict, index) => (
                <li
                  key={`${conflict.code}-${index}`}
                  className={cn(
                    "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm",
                    conflict.severity === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : "border-amber-200 bg-amber-50 text-amber-900",
                  )}
                >
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{conflict.message}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              {missingDates > 0
                ? `${missingDates} lesson(s) still need a date.`
                : "Every lesson has a date."}
            </p>
            <button
              type="button"
              onClick={addLesson}
              className={buttonClass({ variant: "secondary", size: "sm" })}
            >
              <Plus size={14} aria-hidden="true" />
              Add a lesson
            </button>
          </div>

          <div className="space-y-3">
            {lessons.map((lesson, index) => (
              <article
                key={`${lesson.title}-${index}`}
                className="rounded-xl border border-hairline bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={lesson.isAssessment ? "WEEKLY_TEST" : lesson.date ? "PLANNED" : "DRAFT"} />
                    <span className="text-xs text-slate-500">
                      {lesson.date
                        ? new Date(`${lesson.date}T00:00:00.000Z`).toLocaleDateString(
                            "en-GB",
                            {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              timeZone: "UTC",
                            },
                          )
                        : "Date missing"}
                      {lesson.dateSource === "derived"
                        ? lesson.weekNumber
                          ? ` · week ${lesson.weekNumber}, day ${lesson.dayLabel ?? ""}`.trimEnd()
                          : " · from weekday"
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLesson(index)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`lesson-title-${index}`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Lesson title
                    </label>
                    <input
                      id={`lesson-title-${index}`}
                      value={lesson.title}
                      onChange={(event) =>
                        patchLesson(index, { title: event.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`lesson-date-${index}`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Date
                    </label>
                    <input
                      id={`lesson-date-${index}`}
                      type="date"
                      value={lesson.date ?? ""}
                      onChange={(event) =>
                        patchLesson(index, {
                          date: event.target.value || null,
                          dateSource: event.target.value ? "document" : "missing",
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={`lesson-start-${index}`}
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Starts
                      </label>
                      <input
                        id={`lesson-start-${index}`}
                        type="time"
                        value={timeValue(lesson.startMinutes)}
                        onChange={(event) => {
                          const minutes = parseMinutes(event.target.value);
                          patchLesson(index, {
                            startMinutes: minutes,
                            startTime: minutes === null ? null : event.target.value,
                          });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`lesson-end-${index}`}
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Ends
                      </label>
                      <input
                        id={`lesson-end-${index}`}
                        type="time"
                        value={timeValue(lesson.endMinutes)}
                        onChange={(event) => {
                          const minutes = parseMinutes(event.target.value);
                          patchLesson(index, {
                            endMinutes: minutes,
                            endTime: minutes === null ? null : event.target.value,
                          });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`lesson-topic-${index}`}
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Curriculum topic
                    </label>
                    <input
                      id={`lesson-topic-${index}`}
                      value={lesson.topic ?? ""}
                      onChange={(event) =>
                        patchLesson(index, { topic: event.target.value || null })
                      }
                      className={inputClass}
                      placeholder="Match with an approved topic"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={lesson.isAssessment}
                      onChange={(event) =>
                        patchLesson(index, { isAssessment: event.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-uhms-blue"
                    />
                    Weekly assessment (Friday)
                  </label>
                </div>

                <details className="mt-3 rounded-lg border border-hairline bg-slate-50/60 p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                    Objectives, activities and resources
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["objectives", "Learning objectives"],
                        ["activities", "Teaching activities"],
                        ["resources", "Resources"],
                        ["assessments", "Assessment activities"],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field} className="sm:col-span-2">
                        <label
                          htmlFor={`lesson-${field}-${index}`}
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          {label}
                        </label>
                        <textarea
                          id={`lesson-${field}-${index}`}
                          value={lesson[field].join("\n")}
                          onChange={(event) =>
                            patchLesson(index, {
                              [field]: linesToList(event.target.value),
                            })
                          }
                          className={cn(inputClass, "min-h-20 font-mono text-xs")}
                          placeholder="One item per line"
                        />
                      </div>
                    ))}
                  </div>
                </details>

                <p className="mt-2 flex items-start gap-1.5 text-[11px] text-slate-500">
                  <FileText size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="line-clamp-2">
                    Source: {lesson.sourceQuote || "Added manually"}
                  </span>
                </p>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock3 size={13} aria-hidden="true" />
              Draft schedule · nothing is visible to students until you approve it
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void saveDraft()}
                disabled={busy}
                className={buttonClass({ variant: "secondary" })}
              >
                {phase === "saving" ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw size={15} aria-hidden="true" />
                )}
                Save draft
              </button>
              <button
                type="button"
                onClick={() => void publish()}
                disabled={busy || blockingConflicts.length > 0 || missingDates > 0}
                className={buttonClass()}
              >
                {phase === "publishing" ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={15} aria-hidden="true" />
                )}
                Approve &amp; publish calendar
              </button>
            </div>
          </div>
          {blockingConflicts.length > 0 || missingDates > 0 ? (
            <p className="text-xs text-rose-700">
              Resolve the errors above and give every lesson a date to publish.
            </p>
          ) : null}
          </div>
        </Panel>
      ) : null}

      <Panel
        title="Lesson plan history"
        description="Every upload is kept with its version and status, so an approved schedule can always be traced."
      >
        {uploads.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No lesson plans yet"
            description="Upload a teaching plan to generate your first proposed calendar."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {uploads.map((upload) => (
              <li
                key={upload.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold text-slate-950">
                    <span className="truncate">{upload.originalName}</span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      v{upload.version}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[upload.cohort?.code, upload.curriculum?.code]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    · {new Date(upload.createdAt).toLocaleDateString()}
                    {upload.timeZone ? ` · ${upload.timeZone}` : ""}
                  </p>
                  {upload.errorMessage ? (
                    <p className="mt-1 text-xs text-rose-700">
                      {upload.errorMessage}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={upload.status} />
                  {upload.status === "REVIEW_READY" ? (
                    <button
                      type="button"
                      onClick={() => openReview(upload.id)}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      Review
                    </button>
                  ) : null}
                  {upload.status === "FAILED" ? (
                    <button
                      type="button"
                      onClick={() => void runAnalysis(upload.id)}
                      disabled={busy}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      Retry
                    </button>
                  ) : null}
                  {upload.status === "PUBLISHED" ? (
                    <Link
                      href="/dashboard/calendar"
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      Calendar
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
