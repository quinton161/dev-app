import { notFound } from "next/navigation";
import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageCohorts,
  visibleCohortWhere,
} from "@/src/lib/cohort-access";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import CohortForm, {
  type CohortFormValues,
  type InstructorOption,
} from "../cohort-form";
import EnrollmentManager, {
  type CohortEnrollmentRow,
  type CohortStudentOption,
} from "../enrollment-manager";
import { PageFrame, StatusBadge } from "@/src/components/uhms/primitives";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
];

export default async function CohortDetailPage({
  params,
}: {
  params: Promise<{ cohortId: string }>;
}) {
  return CohortDetailContent({ params });
}

async function CohortDetailContent({
  params,
}: {
  params: Promise<{ cohortId: string }>;
}) {
  const [session, { cohortId }] = await Promise.all([
    requireRole(allowedRoles),
    params,
  ]);
  const canManage = canManageCohorts(session.user.role);
  const hubFilter = await activeHubFilter(session);
  const cohort = await prisma.cohort.findFirst({
    where: {
      id: cohortId,
      ...(await visibleCohortWhere(session)),
    },
    select: {
      id: true,
      hubId: true,
      name: true,
      code: true,
      startDate: true,
      endDate: true,
      status: true,
      instructorId: true,
      instructor: {
        select: {
          user: { select: { firstName: true, lastName: true } },
        },
      },
      enrollments: {
        orderBy: { enrolledAt: "desc" },
        select: {
          studentId: true,
          status: true,
          enrolledAt: true,
          student: {
            select: {
              id: true,
              studentCode: true,
              userId: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  email: true,
                  isActive: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cohort) {
    notFound();
  }

  const activeEnrollments = cohort.enrollments.filter(
    (enrollment) => enrollment.status === "ACTIVE",
  );
  const studentEnrollment =
    session.user.role === UserRole.STUDENT
      ? cohort.enrollments.find(
          (enrollment) => enrollment.student.userId === session.user.id,
        )
      : undefined;
  const [instructorRecords, availableStudents] = canManage
    ? await Promise.all([
        prisma.instructor.findMany({
          where: {
            user: { ...hubFilter, isActive: true, role: UserRole.INSTRUCTOR },
          },
          orderBy: [{ user: { lastName: "asc" } }, { employeeCode: "asc" }],
          select: {
            id: true,
            employeeCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        }),
        prisma.student.findMany({
          where: {
            user: {
              ...hubFilter,
              hubId: cohort.hubId,
              isActive: true,
              role: UserRole.STUDENT,
            },
            enrollments: {
              none: {
                cohortId,
                status: "ACTIVE",
              },
            },
          },
          orderBy: [{ user: { lastName: "asc" } }, { studentCode: "asc" }],
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        }),
      ])
    : [[], []];

  const instructors: InstructorOption[] = instructorRecords.map(
    (instructor) => ({
      id: instructor.id,
      employeeCode: instructor.employeeCode,
      firstName: instructor.user.firstName,
      lastName: instructor.user.lastName,
    }),
  );
  const studentOptions: CohortStudentOption[] = availableStudents.map(
    (student) => ({
      id: student.id,
      studentCode: student.studentCode,
      firstName: student.user.firstName,
      lastName: student.user.lastName,
    }),
  );
  const enrollmentRows: CohortEnrollmentRow[] = cohort.enrollments
    .filter((enrollment) =>
      canManage || session.user.role === UserRole.INSTRUCTOR
        ? enrollment.status === "ACTIVE"
        : enrollment.student.userId === session.user.id,
    )
    .map((enrollment) => ({
      studentId: enrollment.student.id,
      studentCode: enrollment.student.studentCode,
      firstName: enrollment.student.user.firstName,
      lastName: enrollment.student.user.lastName,
      email: enrollment.student.user.email,
      status: enrollment.status,
      enrolledAt: enrollment.enrolledAt.toISOString(),
    }));

  const initialValues: CohortFormValues = {
    name: cohort.name,
    code: cohort.code,
    startDate: cohort.startDate.toISOString().slice(0, 10),
    endDate: cohort.endDate?.toISOString().slice(0, 10) ?? "",
    status: cohort.status,
    instructorId: cohort.instructorId ?? "",
  };

  return (
    <PageFrame maxWidth="6xl">
      <Link
        href="/dashboard/cohorts"
        className="glass-chip press-soft mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-uhms-blue transition hover:text-blue-900"
      >
        ← Cohorts
      </Link>

      <header className="glass-panel glass-sheen enter relative mb-6 mt-3 overflow-hidden rounded-3xl p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-blue-400/20 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold tracking-[0.16em] text-uhms-blue uppercase">
              {cohort.code}
            </p>
            <h1 className="title-gradient mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {cohort.name}
            </h1>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>
                {cohort.startDate.toLocaleDateString()}
                {cohort.endDate && ` – ${cohort.endDate.toLocaleDateString()}`}
              </span>
              <StatusBadge status={cohort.status} />
            </p>
          </div>
          <p className="glass-tile shrink-0 rounded-2xl px-3.5 py-2.5 text-sm text-slate-600">
            Instructor:{" "}
            <span className="font-semibold text-slate-900">
              {cohort.instructor
                ? `${cohort.instructor.user.firstName} ${cohort.instructor.user.lastName}`
                : "Unassigned"}
            </span>
          </p>
        </div>
      </header>

      {canManage && (
        <section className="glass-panel glass-sheen mb-6 rounded-3xl p-5 sm:p-6">
          <h2 className="mb-5 text-xl font-bold tracking-tight text-slate-900">
            Edit cohort
          </h2>
          <CohortForm
            cohortId={cohort.id}
            instructors={instructors}
            initialValues={initialValues}
          />
        </section>
      )}

      <section className="glass-panel glass-sheen rounded-3xl p-5 sm:p-6">
        <header className="mb-6">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {session.user.role === UserRole.STUDENT
              ? "Your enrollment"
              : "Cohort roster"}
          </h2>
          {session.user.role !== UserRole.STUDENT && (
            <p className="mt-1 text-sm text-slate-600">
              {activeEnrollments.length} active{" "}
              {activeEnrollments.length === 1 ? "student" : "students"}
            </p>
          )}
        </header>

        {session.user.role === UserRole.STUDENT ? (
          <div className="glass-tile rounded-2xl p-5 text-sm text-slate-700">
            {studentEnrollment ? (
              <>
                Your enrollment is{" "}
                <span className="font-semibold">
                  {studentEnrollment.status.toLowerCase()}
                </span>{" "}
                (since {studentEnrollment.enrolledAt.toLocaleDateString()}).
              </>
            ) : (
              "Your enrollment record is unavailable."
            )}
          </div>
        ) : (
          <EnrollmentManager
            cohortId={cohort.id}
            students={studentOptions}
            enrollments={enrollmentRows}
            canManage={canManage}
          />
        )}

        {canManage && (
          <details className="group mt-8">
            <summary className="glass-chip inline-flex cursor-pointer list-none items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:text-slate-900">
              Enrollment history
            </summary>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              {cohort.enrollments
                .filter((enrollment) => enrollment.status !== "ACTIVE")
                .map((enrollment) => (
                  <li
                    key={enrollment.studentId}
                    className="flex flex-wrap justify-between gap-2 border-t border-white/55 pt-3"
                  >
                    <span>
                      {enrollment.student.studentCode} -{" "}
                      {enrollment.student.user.firstName}{" "}
                      {enrollment.student.user.lastName}
                    </span>
                    <span>
                      {enrollment.status.toLowerCase()} ·{" "}
                      {enrollment.enrolledAt.toLocaleDateString()}
                    </span>
                  </li>
                ))}
              {cohort.enrollments.every(
                (enrollment) => enrollment.status === "ACTIVE",
              ) && <li>No previous withdrawals or completions.</li>}
            </ul>
          </details>
        )}
      </section>
    </PageFrame>
  );
}
