"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, NotebookPen } from "lucide-react";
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

export type LessonItem = {
  id: string;
  date: string;
  title: string;
  objectives: string[];
  activities: string[];
  planTitle: string;
  cohort: { id: string; name: string; code: string };
  timeZone: string | null;
  checkIns: {
    studentId: string;
    status: string;
    checkedInAt: string | null;
    source: string;
  }[];
  record: {
    status: string;
    topicsCovered: string[];
    understanding: string | null;
    challenges: string | null;
    outstanding: string | null;
    deviation: string | null;
    attendance: { studentId: string; status: string }[];
  } | null;
};

type StudentOption = { id: string; name: string; studentCode: string };

const attendanceOptions = ["PRESENT", "LATE", "ABSENT", "EXCUSED"];

function checkInLabel(item: LessonItem, studentId: string) {
  const entry = item.checkIns.find(
    (checkIn) => checkIn.studentId === studentId && checkIn.checkedInAt,
  );

  if (!entry?.checkedInAt) {
    return null;
  }

  const time = new Date(entry.checkedInAt).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: item.timeZone ?? undefined,
  });

  return entry.status === "LATE" ? `checked in ${time} (late)` : `checked in ${time}`;
}

export default function LessonWorkspace({
  items,
  todayIso,
  cohorts,
}: {
  items: LessonItem[];
  todayIso: string;
  cohorts: { id: string; name: string; code: string; students: StudentOption[] }[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"upcoming" | "past" | "all">("upcoming");
  const [selected, setSelected] = useState<LessonItem | null>(null);
  const [status, setStatus] = useState("COMPLETED");
  const [attendance, setAttendance] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const visible = useMemo(() => {
    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
    if (filter === "upcoming") {
      return sorted.filter((item) => item.date.slice(0, 10) >= todayIso);
    }
    if (filter === "past") {
      return sorted.filter((item) => item.date.slice(0, 10) < todayIso).reverse();
    }
    return sorted.reverse();
  }, [items, filter, todayIso]);

  const studentsForSelected = selected
    ? (cohorts.find((cohort) => cohort.id === selected.cohort.id)?.students ?? [])
    : [];

  function openLesson(item: LessonItem) {
    setSelected(item);
    setStatus(item.record?.status ?? "COMPLETED");
    const defaults: Record<string, string> = {};
    const students =
      cohorts.find((cohort) => cohort.id === item.cohort.id)?.students ?? [];
    for (const student of students) {
      const recorded = item.record?.attendance.find(
        (entry) => entry.studentId === student.id,
      );
      const checkedIn = item.checkIns.find(
        (entry) => entry.studentId === student.id,
      );
      // Unmarked stays unmarked: attendance is a decision, never a silent default.
      defaults[student.id] = recorded?.status ?? checkedIn?.status ?? "";
    }
    setAttendance(defaults);
    setMessage("");
    setIsError(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/teaching-plan-items/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: data.get("status"),
          topicsCovered: String(data.get("topicsCovered") ?? "")
            .split(/\r?\n|,/)
            .map((entry) => entry.trim())
            .filter(Boolean),
          understanding: String(data.get("understanding") ?? "").trim() || undefined,
          challenges: String(data.get("challenges") ?? "").trim() || undefined,
          outstanding: String(data.get("outstanding") ?? "").trim() || undefined,
          deviation: String(data.get("deviation") ?? "").trim() || undefined,
          attendance: Object.entries(attendance)
            .filter(([, studentStatus]) => studentStatus !== "")
            .map(([studentId, studentStatus]) => ({
              studentId,
              status: studentStatus,
            })),
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save the lesson record.");
        return;
      }

      setMessage(result.message ?? "Lesson record saved.");
      setSelected(null);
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
        <div className="flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Lesson filter">
          {(
            [
              { key: "upcoming", label: "Upcoming" },
              { key: "past", label: "Past" },
              { key: "all", label: "All" },
            ] as const
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={filter === option.key}
              onClick={() => setFilter(option.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                filter === option.key
                  ? "bg-white text-uhms-navy shadow-sm"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {visible.filter((item) => item.record).length} of {visible.length} lessons recorded
        </p>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No lessons in this view"
          description="Teaching-plan items for your cohorts appear here once a plan is generated."
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {visible.map((item) => {
            const date = new Date(item.date);
            const isFriday = date.getUTCDay() === 5;
            return (
              <li
                key={item.id}
                className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "flex w-14 shrink-0 flex-col items-center rounded-xl px-2 py-1.5",
                      isFriday
                        ? "bg-amber-50 text-amber-800"
                        : "bg-uhms-blue-soft text-uhms-blue",
                    )}
                  >
                    <span className="text-[10px] font-semibold tracking-wide uppercase">
                      {date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                    </span>
                    <span className="text-lg leading-tight font-bold">{date.getUTCDate()}</span>
                    <span className="text-[9px] font-semibold uppercase">
                      {date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-950">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.cohort.name} ({item.cohort.code}) · {item.planTitle}
                    </p>
                  </div>
                  <span className="ml-auto shrink-0">
                    <StatusBadge status={item.record ? item.record.status : "PLANNED"} />
                  </span>
                </div>

                {isFriday ? (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                    Friday assessment — record completion and results, not a normal lesson.
                  </p>
                ) : null}

                {item.objectives.length > 0 ? (
                  <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-slate-600">
                    {item.objectives.slice(0, 3).map((objective) => (
                      <li key={objective}>{objective}</li>
                    ))}
                  </ul>
                ) : null}

                {item.record ? (
                  <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">Recorded</p>
                    {item.record.topicsCovered.length > 0 ? (
                      <p className="mt-1">Covered: {item.record.topicsCovered.join(", ")}</p>
                    ) : null}
                    {item.record.challenges ? (
                      <p className="mt-1">Challenges: {item.record.challenges}</p>
                    ) : null}
                    {item.record.outstanding ? (
                      <p className="mt-1">Outstanding: {item.record.outstanding}</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openLesson(item)}
                    className={buttonClass({
                      variant: item.record ? "secondary" : "primary",
                      size: "sm",
                    })}
                  >
                    {item.record ? <Check size={14} aria-hidden="true" /> : <NotebookPen size={14} aria-hidden="true" />}
                    {item.record ? "Update record" : "Record lesson"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        size="lg"
        title={selected ? `Record: ${selected.title}` : "Record lesson"}
        description={
          selected
            ? `${new Date(selected.date).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              })} · ${selected.cohort.name}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" form="lesson-form" disabled={pending}>
              {pending ? "Saving…" : "Save record"}
            </Button>
          </>
        }
      >
        <form id="lesson-form" className="space-y-4" onSubmit={handleSubmit}>
          <Field label="Lesson outcome" htmlFor="lesson-status">
            <select
              id="lesson-status"
              name="status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={inputClass}
            >
              <option value="COMPLETED">Completed as planned</option>
              <option value="PARTIAL">Partially completed</option>
              <option value="NOT_COMPLETED">Not completed</option>
            </select>
          </Field>

          <Field
            label="Topics actually covered"
            htmlFor="lesson-topics"
            hint="One topic per line or separated by commas."
          >
            <textarea
              id="lesson-topics"
              name="topicsCovered"
              rows={2}
              className={inputClass}
              defaultValue={selected?.record?.topicsCovered.join("\n") ?? ""}
            />
          </Field>

          <Field label="Student understanding" htmlFor="lesson-understanding">
            <textarea
              id="lesson-understanding"
              name="understanding"
              rows={2}
              className={inputClass}
              defaultValue={selected?.record?.understanding ?? ""}
              placeholder="How well did the cohort grasp the material?"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Challenges experienced" htmlFor="lesson-challenges">
              <textarea
                id="lesson-challenges"
                name="challenges"
                rows={3}
                className={inputClass}
                defaultValue={selected?.record?.challenges ?? ""}
              />
            </Field>
            <Field label="Outstanding activities" htmlFor="lesson-outstanding">
              <textarea
                id="lesson-outstanding"
                name="outstanding"
                rows={3}
                className={inputClass}
                defaultValue={selected?.record?.outstanding ?? ""}
              />
            </Field>
          </div>

          <Field
            label="Difference from the plan"
            htmlFor="lesson-deviation"
            hint="Required when the lesson was partially completed or not completed."
            error={status !== "COMPLETED" ? "Explain what changed and why." : undefined}
          >
            <textarea
              id="lesson-deviation"
              name="deviation"
              rows={2}
              className={inputClass}
              defaultValue={selected?.record?.deviation ?? ""}
            />
          </Field>

          {studentsForSelected.length > 0 ? (
            <fieldset className="rounded-xl border border-hairline p-3">
              <legend className="px-1 text-sm font-medium text-slate-700">Attendance</legend>
              <p className="mt-1 text-xs text-slate-500">
                Students check themselves in from 15 minutes before the 09:30 start.
                Check-ins appear here automatically; only the students you mark are saved.
              </p>
              <ul className="mt-2 space-y-2">
                {studentsForSelected.map((student) => {
                  const checkedIn = selected
                    ? checkInLabel(selected, student.id)
                    : null;

                  return (
                    <li
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className="text-sm text-slate-800">
                        {student.name}
                        <span className="ml-2 text-xs text-slate-500">{student.studentCode}</span>
                        {checkedIn ? (
                          <span className="ml-2 text-xs font-medium text-emerald-700">
                            {checkedIn}
                          </span>
                        ) : null}
                      </span>
                      <label className="sr-only" htmlFor={`attendance-${student.id}`}>
                        Attendance for {student.name}
                      </label>
                      <select
                        id={`attendance-${student.id}`}
                        value={attendance[student.id] ?? ""}
                        onChange={(event) =>
                          setAttendance((current) => ({
                            ...current,
                            [student.id]: event.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                      >
                        <option value="">Not marked</option>
                        {attendanceOptions.map((option) => (
                          <option key={option} value={option}>
                            {option.charAt(0) + option.slice(1).toLowerCase()}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ) : (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              No active students are enrolled in this cohort yet.
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
