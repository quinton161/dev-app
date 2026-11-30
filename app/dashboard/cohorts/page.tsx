import { Suspense } from "react";
import Link from "next/link";
import { CohortStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageCohorts,
  visibleCohortWhere,
} from "@/src/lib/cohort-access";
import { requireRole } from "@/src/lib/authorization";
import CohortForm, { type InstructorOption } from "./cohort-form";
import { DashboardLoadingState, DashboardPageHeader } from "../dashboard-foundations";
import { PageFrame } from "@/src/components/uhms/primitives";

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
  const [cohorts, instructorRecords] = await Promise.all([
    prisma.cohort.findMany({
      where: visibleCohortWhere(session),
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
          where: { user: { isActive: true, role: UserRole.INSTRUCTOR } },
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

  return (
    <PageFrame>
        <DashboardPageHeader
          title="Cohorts"
          description={
            canManage
              ? "Create cohorts, assign instructors, and manage student enrollment."
              : session.user.role === UserRole.INSTRUCTOR
                ? "Cohorts assigned to you and their student rosters."
                : "Your current cohort enrollments."
          }
        />

        {canManage && (
          <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-xl font-bold text-slate-950">
              Create a cohort
            </h2>
            <CohortForm instructors={instructors} />
          </section>
        )}

        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          <header className="border-b border-slate-200 p-6">
            <h2 className="text-xl font-bold text-slate-950">
              {canManage ? "All cohorts" : "Your cohorts"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {cohorts.length} {cohorts.length === 1 ? "cohort" : "cohorts"}
            </p>
          </header>

          {cohorts.length === 0 ? (
            <p className="p-10 text-center text-slate-600">
              {canManage
                ? "No cohorts yet. Create the first cohort above."
                : "You do not have any cohort assignments yet."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-5 py-4">
                      Cohort
                    </th>
                    <th scope="col" className="px-5 py-4">
                      Dates
                    </th>
                    <th scope="col" className="px-5 py-4">
                      Instructor
                    </th>
                    <th scope="col" className="px-5 py-4">
                      Students
                    </th>
                    <th scope="col" className="px-5 py-4">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((cohort) => (
                    <tr
                      key={cohort.id}
                      className="border-t border-slate-100 text-slate-700"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/dashboard/cohorts/${cohort.id}`}
                          className="font-semibold text-blue-700 hover:text-blue-900"
                        >
                          {cohort.name}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          {cohort.code}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <time dateTime={cohort.startDate.toISOString()}>
                          {cohort.startDate.toLocaleDateString()}
                        </time>
                        {cohort.endDate && (
                          <>
                            {" - "}
                            <time dateTime={cohort.endDate.toISOString()}>
                              {cohort.endDate.toLocaleDateString()}
                            </time>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {cohort.instructor
                          ? `${cohort.instructor.user.firstName} ${cohort.instructor.user.lastName}`
                          : "Unassigned"}
                      </td>
                      <td className="px-5 py-4">
                        {cohort._count.enrollments}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            cohort.status === CohortStatus.ACTIVE
                              ? "bg-green-100 text-green-800"
                              : cohort.status === CohortStatus.CANCELLED
                                ? "bg-red-100 text-red-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {cohort.status.toLowerCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
    </PageFrame>
  );
}
