"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Code2,
  ExternalLink,
  FileText,
  MessageSquare,
  UserRound,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  ProgressBar,
  StatusBadge,
  buttonClass,
  formatLabel,
  inputClass,
} from "@/src/components/uhms/primitives";
import { cn } from "@/src/components/uhms/cn";
import ProjectReviewReport, {
  ProjectScopeBlock,
} from "@/src/components/uhms/project-review-report";
import type { StudentAcademicRecord } from "@/src/lib/academic-records";

const sections = [
  { id: "personal", label: "01. Personal", icon: UserRound },
  { id: "progress", label: "02. Progress", icon: BookOpen },
  { id: "calendar", label: "03. Calendar", icon: CalendarDays },
  { id: "projects", label: "04. Projects", icon: Code2 },
  { id: "assignments", label: "05. Assessments", icon: ClipboardCheck },
  { id: "feedback", label: "06. Feedback", icon: MessageSquare },
  { id: "documents", label: "07. Documents", icon: FileText },
] as const;

type SectionId = (typeof sections)[number]["id"];

function shortDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function assignmentStatus(state: string, overdue: boolean) {
  if (overdue) return "OVERDUE";
  if (state === "GRADED") return "GRADED";
  if (state === "AWAITING_ASSESSMENT") return "SUBMITTED";
  return "NOT_SUBMITTED";
}

export default function StudentFolder({
  record,
  canWrite,
  isOwnProfile,
}: {
  record: StudentAcademicRecord;
  canWrite: boolean;
  isOwnProfile: boolean;
}) {
  const router = useRouter();
  const [section, setSection] = useState<SectionId>("personal");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [expandedProject, setExpandedProject] = useState<string | null>(null);

  function report(error: boolean, text: string) {
    setIsError(error);
    setMessage(text);
  }

  async function submitJson(
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    body: unknown,
    key: string,
    onSuccess?: () => void,
  ) {
    setPending(key);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(path, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        report(true, result.message ?? "Unable to save that change.");
        return;
      }

      report(false, result.message ?? "Saved.");
      onSuccess?.();
      router.refresh();
    } catch {
      report(true, "Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function addFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await submitJson(
      `/api/students/${record.student.id}/feedback`,
      "POST",
      {
        kind: data.get("kind"),
        area: String(data.get("area") ?? "").trim() || undefined,
        body: data.get("body"),
      },
      "feedback",
      () => form.reset(),
    );
  }

  async function openIntervention(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await submitJson(
      `/api/students/${record.student.id}/interventions`,
      "POST",
      {
        reason: data.get("reason"),
        action: String(data.get("action") ?? "").trim() || undefined,
      },
      "intervention",
      () => form.reset(),
    );
  }

  async function resolveIntervention(id: string) {
    const outcome = window.prompt("What was the outcome of this support record?");
    if (!outcome || outcome.trim().length < 3) {
      return;
    }
    await submitJson(
      `/api/students/${record.student.id}/interventions`,
      "PATCH",
      { interventionId: id, outcome },
      `resolve-${id}`,
    );
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending("document");
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(
        `/api/students/${record.student.id}/documents`,
        { method: "POST", body: data },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        report(true, result.message ?? "Unable to upload the document.");
        return;
      }

      report(false, result.message ?? "Document added.");
      form.reset();
      router.refresh();
    } catch {
      report(true, "Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      <nav
        aria-label="Academic folder sections"
        className="uhms-scroll flex gap-1 overflow-x-auto rounded-2xl border border-hairline bg-surface p-2 shadow-panel"
      >
        {sections.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() => setSection(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition",
                active
                  ? "bg-uhms-blue text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <Icon size={14} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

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

      {section === "personal" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Personal information">
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Full name" value={`${record.student.firstName} ${record.student.lastName}`} />
              <Detail label="Student number" value={record.student.studentCode} />
              <Detail label="Email" value={record.student.email} />
              <Detail label="Phone" value={record.student.phone ?? "Not recorded"} />
              <Detail label="Enrolled on" value={shortDate(record.student.enrolledAt)} />
              <Detail
                label="Account status"
                value={record.student.isActive ? "Active" : "Inactive"}
              />
              <Detail
                label="Curriculum track"
                value={record.student.specialisation?.name ?? "Shared Crash Course"}
              />
              <Detail
                label="Assigned instructors"
                value={
                  record.student.instructors.length === 0
                    ? "None assigned"
                    : record.student.instructors
                        .map((instructor) => `${instructor.name} (${instructor.cohortCode})`)
                        .join(", ")
                }
              />
            </dl>
          </Panel>

          <Panel title="Cohort enrolments">
            {record.student.cohorts.length === 0 ? (
              <EmptyState
                title="No cohort enrolment"
                description="Enrol this student in a cohort so lessons, assignments and attendance appear in the folder."
              />
            ) : (
              <ul className="divide-y divide-hairline">
                {record.student.cohorts.map((cohort) => (
                  <li key={cohort.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/dashboard/cohorts/${cohort.id}`}
                        className="font-semibold text-uhms-blue hover:text-blue-800"
                      >
                        {cohort.name} ({cohort.code})
                      </Link>
                      <StatusBadge status={cohort.enrollmentStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {shortDate(cohort.startDate)}
                      {cohort.endDate ? ` – ${shortDate(cohort.endDate)}` : " – ongoing"}
                      {cohort.instructorName ? ` · ${cohort.instructorName}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      {section === "progress" ? (
        <div className="space-y-4">
          <Panel
            title="Curriculum progress"
            description="Topics count as covered once a lesson covering them has been recorded as delivered."
          >
            {record.modules.length === 0 ? (
              <EmptyState
                title="No curriculum assigned"
                description="Modules appear once a curriculum track is active for this student."
              />
            ) : (
              <ul className="space-y-5">
                {record.modules.map((module) => (
                  <li key={module.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold text-slate-950">
                        Module {module.number}: {module.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {module.coveredTopicCount}/{module.topicCount} topics ·{" "}
                        {module.curriculumName}
                      </p>
                    </div>
                    <div className="mt-2">
                      <ProgressBar
                        value={module.coveredTopicCount}
                        max={Math.max(1, module.topicCount)}
                        tone={
                          module.coveredTopicCount === 0
                            ? "amber"
                            : module.coveredTopicCount === module.topicCount
                              ? "emerald"
                              : "blue"
                        }
                        label={`${module.title} coverage`}
                      />
                    </div>
                    {module.outstandingTopics.length > 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Outstanding: {module.outstandingTopics.join(", ")}
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-emerald-700">
                        All topics delivered.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Learning highlights">
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail
                  label="Lessons recorded"
                  value={String(record.metrics.lessonsRecorded)}
                />
                <Detail
                  label="Lessons attended"
                  value={String(record.metrics.lessonsAttended)}
                />
                <Detail
                  label="Graded assessments"
                  value={String(record.metrics.gradedCount)}
                />
                <Detail
                  label="Average score"
                  value={
                    record.metrics.averageScore === null
                      ? "No results yet"
                      : `${record.metrics.averageScore}%`
                  }
                />
              </dl>
            </Panel>
            <Panel title="Achievements">
              {record.achievements.length === 0 ? (
                <p className="text-sm text-slate-600">No achievements recorded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {record.achievements.map((achievement) => (
                    <li key={achievement.id}>
                      <p className="text-sm font-semibold text-slate-950">
                        {achievement.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {shortDate(achievement.awardedAt)} · {achievement.awardedByName}
                      </p>
                      {achievement.description ? (
                        <p className="mt-1 text-sm text-slate-600">
                          {achievement.description}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      ) : null}

      {section === "calendar" ? (
        <div className="space-y-4">
          <Panel title="Upcoming learning" description="The next two weeks.">
            {record.upcoming.length === 0 ? (
              <EmptyState
                title="Nothing scheduled"
                description="Lessons appear once a teaching plan for this cohort is published."
              />
            ) : (
              <ul className="divide-y divide-hairline">
                {record.upcoming.map((lesson) => (
                  <li
                    key={lesson.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-950">
                        {lesson.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(`${lesson.date}T00:00:00Z`).toLocaleDateString("en-GB", {
                          weekday: "long",
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {lesson.cohortCode}
                      </p>
                    </div>
                    {lesson.lessonStatus === "FRIDAY_TEST" ? (
                      <StatusBadge status="WEEKLY_TEST" />
                    ) : (
                      <StatusBadge status="PLANNED" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Lesson history and attendance"
            description="Recorded lessons from the last four months."
          >
            {record.lessons.length === 0 ? (
              <p className="text-sm text-slate-600">
                No lessons have been recorded for this student yet.
              </p>
            ) : (
              <div className="uhms-scroll -mx-5 overflow-x-auto sm:-mx-6">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-hairline text-[11px] tracking-[0.12em] text-slate-500 uppercase">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Lesson</th>
                      <th className="px-5 py-3">Attendance</th>
                      <th className="px-5 py-3">Delivery</th>
                      <th className="px-5 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {record.lessons.map((lesson) => (
                      <tr key={lesson.id}>
                        <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                          {shortDate(`${lesson.date}T00:00:00Z`)}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {lesson.title}
                        </td>
                        <td className="px-5 py-3">
                          {lesson.attendance ? (
                            <StatusBadge status={lesson.attendance} />
                          ) : (
                            <span className="text-xs text-slate-400">Not recorded</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          {lesson.lessonStatus ? (
                            <StatusBadge status={lesson.lessonStatus} />
                          ) : (
                            <span className="text-xs text-slate-400">Scheduled</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {lesson.outstanding || lesson.challenges || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {section === "projects" ? (
        <div className="space-y-4">
          {record.projects.length === 0 ? (
            <EmptyState
              icon={Code2}
              title="No GitHub projects yet"
              description="When the student submits a repository and scope, the AI review and the instructor's final score appear here."
            />
          ) : (
            record.projects.map((project) => (
              <Panel
                key={project.id}
                title={`Repository review · ${project.status.toLowerCase()}`}
                actions={
                  <StatusBadge status={project.reviewedAt ? "REVIEWED" : project.status} />
                }
              >
                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-uhms-blue hover:text-blue-800"
                >
                  {project.repoUrl}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
                <p className="mt-1 text-xs text-slate-500">
                  Submitted {shortDate(project.createdAt)}
                  {project.analyzedAt
                    ? ` · AI review ${shortDate(project.analyzedAt)}`
                    : " · AI review not run"}
                </p>

                {project.scope ? (
                  <div className="mt-3">
                    <ProjectScopeBlock scope={project.scope} />
                  </div>
                ) : null}

                {project.reviewedAt ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    <p className="font-semibold">
                      Final score: {project.instructorScore ?? "—"}/100
                    </p>
                    {project.instructorFeedback ? (
                      <p className="mt-1">{project.instructorFeedback}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Awaiting instructor cross-check. The AI review is a
                    recommendation only.
                  </p>
                )}

                {project.assessment ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProject(
                          expandedProject === project.id ? null : project.id,
                        )
                      }
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                      aria-expanded={expandedProject === project.id}
                    >
                      {expandedProject === project.id
                        ? "Hide AI evidence"
                        : `View AI evidence (${project.assessment.scopeMatch ?? "—"}% scope match)`}
                    </button>
                    {expandedProject === project.id ? (
                      <div className="mt-3">
                        <ProjectReviewReport review={project.assessment} />
                      </div>
                    ) : null}
                  </div>
                ) : project.analysisError ? (
                  <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
                    AI review failed: {project.analysisError}
                  </p>
                ) : null}
              </Panel>
            ))
          )}
        </div>
      ) : null}

      {section === "assignments" ? (
        <Panel
          title="Assignments and assessments"
          description="Every published assessment for this student's cohorts."
        >
          {record.assignments.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No assessments yet"
              description="Assignments, projects and Friday tests appear here once published to the cohort."
            />
          ) : (
            <div className="uhms-scroll -mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline text-[11px] tracking-[0.12em] text-slate-500 uppercase">
                    <th className="px-5 py-3">Assessment</th>
                    <th className="px-5 py-3">Due</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Score</th>
                    <th className="px-5 py-3">Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {record.assignments.map((assignment) => (
                    <tr key={assignment.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{assignment.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatLabel(assignment.kind)}
                          {assignment.repoUrl ? " · repository submitted" : ""}
                        </p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                        {shortDate(assignment.dueAt)}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge
                          status={assignmentStatus(assignment.state, assignment.overdue)}
                        />
                      </td>
                      <td className="px-5 py-3 font-semibold text-slate-950 tabular-nums">
                        {assignment.score === null
                          ? "—"
                          : `${assignment.score}/${assignment.maxScore}`}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {assignment.feedback ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {section === "feedback" ? (
        <div className="space-y-4">
          <Panel
            title="Instructor feedback"
            description="Shared across every instructor who teaches this student."
          >
            {record.feedback.length === 0 ? (
              <p className="text-sm text-slate-600">No feedback recorded yet.</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {record.feedback.map((entry) => (
                  <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={entry.kind} />
                      {entry.area ? (
                        <span className="text-xs font-medium text-slate-500">
                          {entry.area}
                        </span>
                      ) : null}
                      <span className="text-xs text-slate-400">
                        {entry.authorName} · {shortDate(entry.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-slate-700">
                      {entry.body}
                    </p>
                    {canWrite && !isOwnProfile ? (
                      <button
                        type="button"
                        onClick={() =>
                          void submitJson(
                            `/api/students/${record.student.id}/feedback?feedbackId=${entry.id}`,
                            "DELETE",
                            undefined,
                            `feedback-${entry.id}`,
                          )
                        }
                        disabled={pending === `feedback-${entry.id}`}
                        className="mt-1 text-xs font-semibold text-rose-700 hover:text-rose-900"
                      >
                        Remove note
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {canWrite && !isOwnProfile ? (
            <Panel
              title="Add feedback"
              description="Comments, achievements and support notes land in the student's folder."
            >
              <form className="space-y-4" onSubmit={addFeedback}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Type" htmlFor="feedback-kind">
                    <select id="feedback-kind" name="kind" className={inputClass} defaultValue="COMMENT">
                      <option value="COMMENT">Instructor comment</option>
                      <option value="ACHIEVEMENT">Achievement</option>
                      <option value="SUPPORT">Support note</option>
                    </select>
                  </Field>
                  <Field label="Area (optional)" htmlFor="feedback-area">
                    <input
                      id="feedback-area"
                      name="area"
                      className={inputClass}
                      placeholder="e.g. JavaScript basics, attendance"
                    />
                  </Field>
                </div>
                <Field label="Feedback" htmlFor="feedback-body">
                  <textarea
                    id="feedback-body"
                    name="body"
                    rows={4}
                    required
                    minLength={5}
                    className={inputClass}
                    placeholder="What did you observe, what needs work, and what support will you offer?"
                  />
                </Field>
                <Button type="submit" disabled={pending === "feedback"}>
                  {pending === "feedback" ? "Saving…" : "Add to folder"}
                </Button>
              </form>
            </Panel>
          ) : null}

          <Panel
            title="Support and intervention history"
            description="Concerns, agreed actions and outcomes."
          >
            {record.interventions.length === 0 ? (
              <p className="text-sm text-slate-600">No support records yet.</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {record.interventions.map((intervention) => (
                  <li key={intervention.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={intervention.status} />
                      <span className="text-xs text-slate-400">
                        {intervention.openedByName} · {shortDate(intervention.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                      {intervention.reason}
                    </p>
                    {intervention.action ? (
                      <p className="mt-1 text-sm text-slate-600">
                        Action: {intervention.action}
                      </p>
                    ) : null}
                    {intervention.outcome ? (
                      <p className="mt-1 text-sm text-emerald-800">
                        Outcome: {intervention.outcome}
                      </p>
                    ) : null}
                    {canWrite && intervention.status === "OPEN" ? (
                      <button
                        type="button"
                        onClick={() => void resolveIntervention(intervention.id)}
                        disabled={pending === `resolve-${intervention.id}`}
                        className="mt-1 text-xs font-semibold text-uhms-blue hover:text-blue-800"
                      >
                        Record outcome and close
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {canWrite && !isOwnProfile ? (
              <form className="mt-4 space-y-3 border-t border-hairline pt-4" onSubmit={openIntervention}>
                <Field label="Concern" htmlFor="intervention-reason">
                  <textarea
                    id="intervention-reason"
                    name="reason"
                    rows={2}
                    required
                    minLength={5}
                    className={inputClass}
                    placeholder="What did you notice, and what evidence supports it?"
                  />
                </Field>
                <Field label="Agreed action (optional)" htmlFor="intervention-action">
                  <textarea
                    id="intervention-action"
                    name="action"
                    rows={2}
                    className={inputClass}
                    placeholder="Extra session, re-brief, deadline extension…"
                  />
                </Field>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={pending === "intervention"}
                >
                  {pending === "intervention" ? "Opening…" : "Open support record"}
                </Button>
              </form>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {section === "documents" ? (
        <div className="space-y-4">
          <Panel
            title="Documents and reports"
            description="Certificates, transcripts, reports and support evidence."
          >
            {record.documents.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No documents yet"
                description="Upload certificates, reports or transcripts so the student's academic history is complete."
              />
            ) : (
              <ul className="divide-y divide-hairline">
                {record.documents.map((document) => (
                  <li
                    key={document.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-950">
                        {document.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatLabel(document.category)} · {document.fileName} ·{" "}
                        {Math.max(1, Math.round(document.sizeBytes / 1024))} KB ·{" "}
                        {shortDate(document.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <a
                        href={`/api/students/${record.student.id}/documents/${document.id}`}
                        className="text-xs font-semibold text-uhms-blue hover:text-blue-800"
                      >
                        Download
                      </a>
                      {canWrite && !isOwnProfile ? (
                        <button
                          type="button"
                          onClick={() =>
                            void submitJson(
                              `/api/students/${record.student.id}/documents/${document.id}`,
                              "DELETE",
                              undefined,
                              `document-${document.id}`,
                            )
                          }
                          disabled={pending === `document-${document.id}`}
                          className="text-xs font-semibold text-rose-700 hover:text-rose-900"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {canWrite && !isOwnProfile ? (
            <Panel
              title="Add a document"
              description="PDF, DOCX, ZIP, PNG, JPG or TXT up to 15 MB."
            >
              <form className="space-y-4" onSubmit={uploadDocument}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Title" htmlFor="document-title">
                    <input
                      id="document-title"
                      name="title"
                      className={inputClass}
                      placeholder="e.g. Module 2 certificate"
                    />
                  </Field>
                  <Field label="Category" htmlFor="document-category">
                    <select
                      id="document-category"
                      name="category"
                      className={inputClass}
                      defaultValue="DOCUMENT"
                    >
                      <option value="DOCUMENT">Document</option>
                      <option value="CERTIFICATE">Certificate</option>
                      <option value="REPORT">Report</option>
                      <option value="TRANSCRIPT">Transcript</option>
                      <option value="SUPPORT">Support evidence</option>
                    </select>
                  </Field>
                </div>
                <Field label="File" htmlFor="document-file">
                  <input
                    id="document-file"
                    name="file"
                    type="file"
                    required
                    className={inputClass}
                    accept=".pdf,.docx,.zip,.png,.jpg,.jpeg,.txt"
                  />
                </Field>
                <Button type="submit" disabled={pending === "document"}>
                  {pending === "document" ? "Uploading…" : "Add to folder"}
                </Button>
              </form>
            </Panel>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  description,
  actions,
  children,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-hairline bg-surface shadow-panel">
      {title ? (
        <div className="flex flex-col gap-2 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950">{title}</h2>
            {description ? (
              <p className="mt-1 text-sm text-slate-600">{description}</p>
            ) : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}
