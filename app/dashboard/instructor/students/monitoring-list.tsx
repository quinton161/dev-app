"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ProgressBar,
  formatLabel,
  buttonClass,
} from "@/src/components/uhms/primitives";
import { cn } from "@/src/components/uhms/cn";
import type { AcademicFlag, StudentTrackingRow } from "@/src/lib/academic-records";

const filters: Array<{ id: "ALL" | AcademicFlag; label: string }> = [
  { id: "ALL", label: "All students" },
  { id: "NEEDS_ASSESSMENT", label: "Needs assessment" },
  { id: "OUTSTANDING_WORK", label: "Outstanding work" },
  { id: "FALLING_BEHIND", label: "Falling behind" },
  { id: "LOW_SCORES", label: "Low scores" },
  { id: "INCOMPLETE_PROJECTS", label: "Incomplete projects" },
  { id: "ON_TRACK", label: "Progressing normally" },
];

export default function MonitoringList({
  rows,
}: {
  rows: StudentTrackingRow[];
}) {
  const [filter, setFilter] = useState<"ALL" | AcademicFlag>("ALL");
  const [cohort, setCohort] = useState("ALL");
  const [query, setQuery] = useState("");

  const cohorts = useMemo(() => {
    const codes = new Set<string>();
    rows.forEach((row) => row.cohortCodes.forEach((code) => codes.add(code)));
    return [...codes].sort();
  }, [rows]);

  const visible = rows.filter((row) => {
    const matchesFilter = filter === "ALL" || row.flags.includes(filter);
    const matchesCohort =
      cohort === "ALL" || row.cohortCodes.includes(cohort);
    const search = query.trim().toLowerCase();
    const matchesQuery =
      !search ||
      row.name.toLowerCase().includes(search) ||
      row.studentCode.toLowerCase().includes(search);
    return matchesFilter && matchesCohort && matchesQuery;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-hairline bg-surface p-3 shadow-panel">
        <div className="flex flex-wrap gap-1">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                filter === item.id
                  ? "bg-uhms-blue text-white"
                  : "bg-slate-100 text-slate-600 hover:text-slate-900",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or number"
            aria-label="Search students"
            className="w-44 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-uhms-blue focus:ring-2 focus:ring-blue-100"
          />
          <select
            value={cohort}
            onChange={(event) => setCohort(event.target.value)}
            aria-label="Filter by cohort"
            className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">All cohorts</option>
            {cohorts.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center text-sm text-slate-600">
          No students match this filter.
        </p>
      ) : (
        <div className="uhms-scroll overflow-x-auto rounded-2xl border border-hairline bg-surface shadow-panel">
          <table className="w-full min-w-[60rem] text-left text-sm">
            <caption className="sr-only">Student monitoring</caption>
            <thead>
              <tr className="border-b border-hairline bg-slate-50/80 text-[11px] tracking-[0.12em] text-slate-500 uppercase">
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Current module</th>
                <th className="px-5 py-3">Progress</th>
                <th className="px-5 py-3">Outstanding</th>
                <th className="px-5 py-3">Projects</th>
                <th className="px-5 py-3">Latest result</th>
                <th className="px-5 py-3">Attendance</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {visible.map((row) => (
                <tr key={row.id} className="align-middle">
                  <td className="px-5 py-3">
                    <Link
                      href={`/dashboard/students/${row.id}`}
                      className="flex items-center gap-3"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-uhms-blue-soft text-xs font-bold text-uhms-navy"
                      >
                        {row.initials}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-950 hover:text-uhms-blue">
                          {row.name}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {row.studentCode}
                          {row.cohortCodes.length > 0
                            ? ` · ${row.cohortCodes.join(", ")}`
                            : ""}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-700">
                    {row.currentModule ?? "Not started"}
                  </td>
                  <td className="px-5 py-3">
                    <div className="min-w-24">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {row.moduleProgress === null ? "—" : `${row.moduleProgress}%`}
                      </span>
                      {row.moduleProgress !== null ? (
                        <div className="mt-1">
                          <ProgressBar
                            value={row.moduleProgress}
                            max={100}
                            tone={row.moduleProgress >= 60 ? "emerald" : "amber"}
                            label={`${row.name} module progress`}
                          />
                        </div>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-700 tabular-nums">
                    {row.assignmentsOutstanding} awaiting
                    <span className="block text-xs text-slate-500">
                      {row.assignmentsMissing} overdue
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-700 tabular-nums">
                    {row.projectsAwaitingAssessment}
                  </td>
                  <td className="px-5 py-3">
                    {row.latestResult ? (
                      <>
                        <span className="font-semibold text-slate-950 tabular-nums">
                          {row.latestResult.score}/{row.latestResult.maxScore}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {row.latestResult.title}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">No results</span>
                    )}
                  </td>
                  <td className="px-5 py-3 tabular-nums">
                    {row.attendanceRate === null
                      ? "—"
                      : `${row.attendanceRate}%`}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {row.flags.slice(0, 2).map((flag) => (
                        <span
                          key={flag}
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                            flag === "ON_TRACK"
                              ? "bg-emerald-50 text-emerald-800 ring-emerald-600/20"
                              : flag === "NEEDS_ASSESSMENT"
                                ? "bg-blue-50 text-blue-800 ring-blue-600/20"
                                : "bg-amber-50 text-amber-800 ring-amber-600/20",
                          )}
                        >
                          {formatLabel(flag)}
                        </span>
                      ))}
                      {row.flags.length > 2 ? (
                        <span className="text-[10px] text-slate-500">
                          +{row.flags.length - 2}
                        </span>
                      ) : null}
                    </div>
                    <Link
                      href={`/dashboard/students/${row.id}`}
                      className={cn(
                        buttonClass({ variant: "ghost", size: "sm" }),
                        "mt-1 h-auto px-0 py-0 text-[11px] text-uhms-blue",
                      )}
                    >
                      Open folder →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
