import Link from "next/link";
import { CohortStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageCohorts,
  visibleCohortWhere,
} from "@/src/lib/cohort-access";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import CohortForm, { type InstructorOption } from "./cohort-form";
import { DashboardPageHeader } from "../dashboard-foundations";
import { EmptyState, PageFrame, StatusBadge } from "@/src/components/uhms/primitives";
import { AnimatedContainer } from "@/src/components/uhms/motion";
import { CalendarDays, Layers, Users } from "lucide-react";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
];

export default async function CohortsPage() {
  return CohortsContent();
}

async function CohortsContent() {
  const session = await requireRole(allowedRoles);
  const canManage = canManageCohorts(session.user.role);
  const hubFilter = await activeHubFilter(session);
  const [cohorts, instructorRecords] = await Promise.all([
    prisma.cohort.findMany({
      where: await visibleCohortWhere(session),
      orderBy: [{ startDate: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        code: true,
        startDate: true,
        endDate: true,
        status: true,
        instructor: {
          select: {
            user: { select: { firstName: true, lastName: true } },
          },
        },
        _count: {
          select: { enrollments: { where: { status: "ACTIVE" } } },
        },
      },
    }),
    canManage
      ? prisma.instructor.findMany({
          where: {
            user: { ...hubFilter, isActive: true, role: UserRole.INSTRUCTOR },
          },
          orderBy: [{ user: { lastName: "asc" } }, { employeeCode: "asc" }],
          select: {
            id: true,
            employeeCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        })
      : Promise.resolve([]),
  ]);
  const instructors: InstructorOption[] = instructorRecords.map(
    (instructor) => ({
      id: instructor.id,
      employeeCode: instructor.employeeCode,
      firstName: instructor.user.firstName,
      lastName: instructor.user.lastName,
    }),
  );

  const activeCount = cohorts.filter(
    (cohort) => cohort.status === CohortStatus.ACTIVE,
  ).length;
  const studentCount = cohorts.reduce(
    (total, cohort) => total + cohort._count.enrollments,
    0,
  );

  return (
    <PageFrame>
      <DashboardPageHeader
        eyebrow="Academic structure"
        title="Cohorts"
        description={
          canManage
            ? "Create cohorts, assign instructors, and manage student enrollment."
            : session.user.role === UserRole.INSTRUCTOR
              ? "Cohorts assigned to you and their student rosters."
              : "Your current cohort enrollments."
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <SummaryTile icon={Layers} label="Cohorts" value={cohorts.length} />
        <SummaryTile icon={CalendarDays} label="Active" value={activeCount} />
        <SummaryTile icon={Users} label="Enrolled students" value={studentCount} />
      </div>

      {canManage ? (
        <AnimatedContainer className="mb-6">
          <section className="glass-panel glass-sheen rounded-3xl p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/12 text-uhms-blue ring-1 ring-blue-500/20 ring-inset">
                <Layers size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                  Create a cohort
                </h2>
                <p className="text-sm text-slate-600">
                  Group learners under one instructor and timeline.
                </p>
              </div>
            </div>
            <CohortForm instructors={instructors} />
          </section>
        </AnimatedContainer>
      ) : null}

      <AnimatedContainer>
        <section className="glass-panel glass-sheen overflow-hidden rounded-3xl">
          <header className="flex flex-col gap-2 border-b border-white/55 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              {canManage ? "All cohorts" : "Your cohorts"}
            </h2>
            <p className="glass-chip inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold text-slate-600">
              {cohorts.length} {cohorts.length === 1 ? "cohort" : "cohorts"}
            </p>
          </header>

          {cohorts.length === 0 ? (
            <div className="p-5 sm:p-6">
              <EmptyState
                icon={Layers}
                title="No cohorts yet"
                description={
                  canManage
                    ? "Create the first cohort above to start enrolling students."
                    : "You do not have any cohort assignments yet."
                }
              />
            </div>
          ) : (
            <div className="uhms-scroll overflow-x-auto">
              <table className="uhms-table min-w-[44rem]">
                <thead>
                  <tr>
                    <th scope="col">Cohort</th>
                    <th scope="col">Dates</th>
                    <th scope="col">Instructor</th>
                    <th scope="col">Students</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((cohort) => (
                    <tr key={cohort.id}>
                      <td>
                        <Link
                          href={`/dashboard/cohorts/${cohort.id}`}
                          className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
                        >
                          {cohort.name}
                        </Link>
                        <p className="mt-1 font-mono text-xs text-slate-500">
                          {cohort.code}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        <time dateTime={cohort.startDate.toISOString()}>
                          {cohort.startDate.toLocaleDateString()}
                        </time>
                        {cohort.endDate && (
                          <>
                            <span className="text-slate-400"> — </span>
                            <time dateTime={cohort.endDate.toISOString()}>
                              {cohort.endDate.toLocaleDateString()}
                            </time>
                          </>
                        )}
                      </td>
                      <td>
                        {cohort.instructor
                          ? `${cohort.instructor.user.firstName} ${cohort.instructor.user.lastName}`
                          : "Unassigned"}
                      </td>
                      <td className="tabular-nums">
                        {cohort._count.enrollments}
                      </td>
                      <td>
                        <StatusBadge status={cohort.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </AnimatedContainer>
    </PageFrame>
  );
}

function SummaryTile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Layers;
  label: string;
  value: number;
}) {
  return (
    <div className="glass-tile flex items-center gap-3 rounded-2xl px-4 py-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/70 text-uhms-blue ring-1 ring-white/70 ring-inset">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
          {label}
        </span>
        <span className="block text-lg font-semibold text-slate-900 tabular-nums">
          {value}
        </span>
      </span>
    </div>
  );
}
