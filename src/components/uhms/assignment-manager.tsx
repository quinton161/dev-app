"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Plus } from "lucide-react";
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  Panel,
  StatusBadge,
  buttonClass,
  inputClass,
} from "@/src/components/uhms/primitives";
import { Modal } from "@/src/components/uhms/modal";
import { cn } from "@/src/components/uhms/cn";

export type ManagedAssignment = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  status: string;
  dueAt: string;
  maxScore: number;
  cohort: { id: string; name: string; code: string };
  curriculum: { id: string; name: string } | null;
  submitted: number;
  graded: number;
  average: number | null;
};

export default function AssignmentManager({
  canCreate,
  cohorts,
  curricula,
  assignments,
}: {
  canCreate: boolean;
  cohorts: {
    id: string;
    name: string;
    code: string;
    activeStudents: number;
    instructor: string;
  }[];
  curricula: { id: string; name: string; code: string; type: string }[];
  assignments: ManagedAssignment[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [kind, setKind] = useState("ASSIGNMENT");
  const [filter, setFilter] = useState("ALL");

  const visible = useMemo(
    () =>
      filter === "ALL"
        ? assignments
        : assignments.filter((assignment) =>
            filter === "WEEKLY_TEST"
              ? assignment.kind === "WEEKLY_TEST"
              : assignment.status === filter,
          ),
    [assignments, filter],
  );

  const enrollmentByCohort = useMemo(
    () => new Map(cohorts.map((cohort) => [cohort.id, cohort.activeStudents])),
    [cohorts],
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: data.get("cohortId"),
          curriculumId: data.get("curriculumId") || undefined,
          title: data.get("title"),
          description: data.get("description") || undefined,
          kind: data.get("kind"),
          dueDate: data.get("dueDate"),
          maxScore: data.get("maxScore"),
          status: data.get("status"),
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to create the assessment.");
        return;
      }

      setMessage(result.message ?? "Assessment created.");
      setOpen(false);
      form.reset();
      setKind("ASSIGNMENT");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setBusyId(id);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/assignments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update the assessment.");
        return;
      }

      setMessage(result.message ?? "Assessment updated.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setBusyId(null);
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

      <Panel
        title="Assessment register"
        description="Every assignment and weekly test with live submission counts."
        actions={
          <>
            <label className="sr-only" htmlFor="assessment-filter">
              Filter assessments
            </label>
            <select
              id="assessment-filter"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className={cn(inputClass, "w-auto py-2 text-sm")}
            >
              <option value="ALL">All statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Drafts</option>
              <option value="WEEKLY_TEST">Weekly tests</option>
            </select>
            {canCreate ? (
              <Button onClick={() => setOpen(true)}>
                <Plus size={16} aria-hidden="true" />
                New assessment
              </Button>
            ) : null}
          </>
        }
      >
        <DataTable
          caption="Assessment register"
          rows={visible}
          getRowKey={(assignment) => assignment.id}
          empty={
            <EmptyState
              icon={CalendarPlus}
              title="No assessments yet"
              description="Create the first assignment or Friday weekly test for a cohort."
            />
          }
          columns={[
            {
              key: "title",
              header: "Assessment",
              cell: (assignment) => (
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{assignment.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {assignment.kind === "WEEKLY_TEST"
                      ? "Weekly test"
                      : assignment.kind === "PROJECT"
                        ? "Project"
                        : "Assignment"}
                    {assignment.curriculum ? ` · ${assignment.curriculum.name}` : ""}
                  </p>
                </div>
              ),
            },
            {
              key: "cohort",
              header: "Cohort",
              cell: (assignment) => (
                <span className="text-slate-600">{assignment.cohort.name}</span>
              ),
            },
            {
              key: "due",
              header: "Due",
              cell: (assignment) => (
                <span className="whitespace-nowrap text-slate-600">
                  {new Date(assignment.dueAt).toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              ),
            },
            {
              key: "status",
              header: "Status",
              cell: (assignment) => <StatusBadge status={assignment.status} />,
            },
            {
              key: "submissions",
              header: "Submissions",
              align: "right",
              cell: (assignment) => {
                const expected =
                  enrollmentByCohort.get(assignment.cohort.id) ?? 0;
                return (
                  <span className="text-slate-700 tabular-nums">
                    {assignment.submitted}
                    <span className="text-slate-400">/{expected || "—"}</span>
                  </span>
                );
              },
            },
            {
              key: "average",
              header: "Average",
              align: "right",
              cell: (assignment) => (
                <span className="font-semibold text-slate-900 tabular-nums">
                  {assignment.average === null ? "—" : `${assignment.average}%`}
                </span>
              ),
            },
            {
              key: "actions",
              header: "",
              align: "right",
              cell: (assignment) => (
                <div className="flex justify-end gap-2">
                  {assignment.status === "DRAFT" ? (
                    <button
                      type="button"
                      disabled={busyId === assignment.id}
                      onClick={() => void updateStatus(assignment.id, "PUBLISHED")}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      Publish
                    </button>
                  ) : null}
                  {assignment.status === "PUBLISHED" ? (
                    <button
                      type="button"
                      disabled={busyId === assignment.id}
                      onClick={() => void updateStatus(assignment.id, "CLOSED")}
                      className={buttonClass({ variant: "ghost", size: "sm" })}
                    >
                      Close
                    </button>
                  ) : null}
                  {assignment.status === "CLOSED" ? (
                    <button
                      type="button"
                      disabled={busyId === assignment.id}
                      onClick={() => void updateStatus(assignment.id, "PUBLISHED")}
                      className={buttonClass({ variant: "ghost", size: "sm" })}
                    >
                      Reopen
                    </button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </Panel>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New assessment"
        description="Publish to a cohort now or keep it as a draft for review."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} type="button">
              Cancel
            </Button>
            <Button type="submit" form="assessment-form" disabled={pending}>
              {pending ? "Saving…" : "Save assessment"}
            </Button>
          </>
        }
      >
        <form id="assessment-form" className="space-y-4" onSubmit={handleCreate}>
          <Field label="Title" htmlFor="assessment-title">
            <input
              id="assessment-title"
              name="title"
              required
              minLength={3}
              maxLength={200}
              className={inputClass}
              placeholder="Introduction to React components"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cohort" htmlFor="assessment-cohort">
              <select
                id="assessment-cohort"
                name="cohortId"
                required
                className={inputClass}
                defaultValue=""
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

            <Field label="Type" htmlFor="assessment-kind">
              <select
                id="assessment-kind"
                name="kind"
                required
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                className={inputClass}
              >
                <option value="ASSIGNMENT">Assignment</option>
                <option value="WEEKLY_TEST">Weekly test (Friday)</option>
                <option value="PROJECT">Project</option>
              </select>
            </Field>

            <Field
              label="Due date"
              htmlFor="assessment-due"
              hint={kind === "WEEKLY_TEST" ? "Weekly tests must fall on a Friday." : undefined}
            >
              <input
                id="assessment-due"
                name="dueDate"
                type="date"
                required
                className={inputClass}
              />
            </Field>

            <Field label="Maximum score" htmlFor="assessment-score">
              <input
                id="assessment-score"
                name="maxScore"
                type="number"
                min={1}
                max={1000}
                defaultValue={100}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Curriculum (optional)" htmlFor="assessment-curriculum">
            <select
              id="assessment-curriculum"
              name="curriculumId"
              className={inputClass}
              defaultValue=""
            >
              <option value="">No curriculum linked</option>
              {curricula.map((curriculum) => (
                <option key={curriculum.id} value={curriculum.id}>
                  {curriculum.name} ({curriculum.code})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Instructions" htmlFor="assessment-description">
            <textarea
              id="assessment-description"
              name="description"
              rows={4}
              maxLength={4000}
              className={inputClass}
              placeholder="What students must produce or submit."
            />
          </Field>

          <Field label="Release" htmlFor="assessment-status">
            <select
              id="assessment-status"
              name="status"
              className={inputClass}
              defaultValue="DRAFT"
            >
              <option value="DRAFT">Save as draft</option>
              <option value="PUBLISHED">Publish immediately</option>
            </select>
          </Field>
        </form>
      </Modal>
    </div>
  );
}
