import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { canManageStudentAccounts } from "@/src/lib/student-access";
import {
  canAccessStudentRecord,
  canWriteStudentRecord,
} from "@/src/lib/student-record-access";
import { loadStudentAcademicRecord } from "@/src/lib/academic-records";
import { PageFrame, StatusBadge, formatLabel } from "@/src/components/uhms/primitives";
import StudentAccountControls from "../student-account-controls";
import StudentFolder from "./student-folder";
import { activeHubId } from "@/src/lib/hub-access";

export const dynamic = "force-dynamic";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
];

export default async function StudentFolderPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const [session, { studentId }] = await Promise.all([
    requireRole(allowedRoles),
    params,
  ]);
  const role = session.user.role;
  const access = await canAccessStudentRecord(
    { id: session.user.id, role },
    studentId,
    await activeHubId(session),
  );

  if (!access) {
    if (role === UserRole.INSTRUCTOR) {
      redirect("/unauthorized");
    }
    notFound();
  }

  const record = await loadStudentAcademicRecord(studentId);
  if (!record) {
    notFound();
  }

  const isOwnProfile = role === UserRole.STUDENT;
  const canManage = canManageStudentAccounts(role);
  const canWrite = canWriteStudentRecord(role);
  const primaryCohort = record.student.cohorts[0] ?? null;

  return (
    <PageFrame maxWidth="6xl">
      <Link
        href={isOwnProfile ? "/dashboard" : "/dashboard/students"}
        className="inline-flex text-sm font-semibold text-uhms-blue hover:text-blue-800"
      >
        ← {isOwnProfile ? "Dashboard" : "Student management"}
      </Link>

      <header className="mt-4 mb-6 glass-panel glass-sheen rounded-3xl p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-uhms-blue-soft text-lg font-bold text-uhms-navy"
            >
              {record.student.firstName.charAt(0)}
              {record.student.lastName.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-uhms-blue uppercase">
                {record.student.studentCode} · Academic folder
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight title-gradient sm:text-3xl">
                {record.student.firstName} {record.student.lastName}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{record.student.email}</p>
              <p className="mt-1 text-sm text-slate-500">
                {primaryCohort
                  ? `${primaryCohort.name} (${primaryCohort.code})`
                  : "No cohort enrolment"}
                {record.student.specialisation
                  ? ` · ${record.student.specialisation.name}`
                  : " · Crash Course only"}
                {primaryCohort?.instructorName
                  ? ` · Instructor ${primaryCohort.instructorName}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={record.student.isActive ? "ACTIVE" : "INACTIVE"} />
            {record.flags.map((flag) => (
              <StatusBadge
                key={flag}
                status={
                  flag === "ON_TRACK"
                    ? "ON_TRACK"
                    : flag === "NEEDS_ASSESSMENT"
                      ? "PENDING"
                      : flag === "ATTENDANCE_CONCERN"
                        ? "OVERDUE"
                        : "IN_PROGRESS"
                }
              />
            ))}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-white/50 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Average score",
              value:
                record.metrics.averageScore === null
                  ? "—"
                  : `${record.metrics.averageScore}%`,
            },
            {
              label: "Attendance",
              value:
                record.metrics.attendanceRate === null
                  ? "—"
                  : `${record.metrics.attendanceRate}%`,
            },
            {
              label: "Awaiting marking",
              value: String(record.metrics.assignmentsOutstanding),
            },
            {
              label: "Projects awaiting",
              value: String(record.metrics.projectsAwaitingAssessment),
            },
          ].map((metric) => (
            <div key={metric.label}>
              <dt className="text-xs font-medium text-slate-500">{metric.label}</dt>
              <dd className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>

        <p className="glass-tile mt-5 rounded-2xl px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Next actions: </span>
          {record.nextActions.join(" ")}
        </p>
      </header>

      <StudentFolder record={record} canWrite={canWrite} isOwnProfile={isOwnProfile} />

      {(canManage || isOwnProfile) ? (
        <section className="mt-8 glass-panel glass-sheen rounded-3xl p-6">
          <h2 className="mb-1 text-lg font-semibold text-slate-900">
            {isOwnProfile ? "Your account" : "Manage student account"}
          </h2>
          <p className="mb-5 text-sm text-slate-600">
            Personal details, sign-in status and password recovery. Academic
            records are kept when an account is deactivated.
          </p>
          <StudentAccountControls
            studentId={record.student.id}
            initialValues={{
              firstName: record.student.firstName,
              lastName: record.student.lastName,
              email: record.student.email,
              studentCode: record.student.studentCode,
              isActive: record.student.isActive,
            }}
            canManage={canManage}
            isOwnProfile={isOwnProfile}
          />
        </section>
      ) : null}

      <p className="mt-6 text-xs text-slate-400">
        Folder status: {record.flags.map((flag) => formatLabel(flag)).join(" · ")}
      </p>
    </PageFrame>
  );
}
