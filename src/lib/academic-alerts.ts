import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "./prisma";
import { loadStudentTrackingRows, type AcademicFlag } from "./academic-records";
import { createNotification } from "./notifications";

/** ISO week key so one alert per student and condition exists per week. */
function weekKey(date = new Date()) {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

const alertCopy: Record<
  Exclude<AcademicFlag, "ON_TRACK">,
  { category: "ACADEMIC" | "ASSESSMENT" | "PROJECT" | "ATTENDANCE"; title: string; href: string }
> = {
  FALLING_BEHIND: {
    category: "ACADEMIC",
    title: "is falling behind on submissions",
    href: "/dashboard/instructor/students",
  },
  OUTSTANDING_WORK: {
    category: "ASSESSMENT",
    title: "has outstanding assignments",
    href: "/dashboard/instructor/students",
  },
  NEEDS_ASSESSMENT: {
    category: "PROJECT",
    title: "has work awaiting assessment",
    href: "/dashboard/instructor/marking",
  },
  LOW_SCORES: {
    category: "ASSESSMENT",
    title: "is scoring below the support threshold",
    href: "/dashboard/instructor/students",
  },
  ATTENDANCE_CONCERN: {
    category: "ATTENDANCE",
    title: "has an attendance concern",
    href: "/dashboard/instructor/students",
  },
  INCOMPLETE_PROJECTS: {
    category: "PROJECT",
    title: "has a project without a submitted scope",
    href: "/dashboard/instructor/marking",
  },
};

/**
 * Turns real academic records into instructor alerts. Alerts are advisory:
 * an instructor reviews them, decides what support to offer, and the student is
 * never labelled as failing by the system alone.
 */
export async function syncAcademicAlerts(options: {
  cohortIds: string[] | null;
  instructorUserId?: string | null;
  alsoNotifyManagers?: boolean;
}): Promise<number> {
  const rows = await loadStudentTrackingRows(options.cohortIds);
  const week = weekKey();
  let created = 0;

  for (const row of rows) {
    const attentionFlags = row.flags.filter(
      (flag): flag is Exclude<AcademicFlag, "ON_TRACK"> => flag !== "ON_TRACK",
    );
    if (attentionFlags.length === 0) {
      continue;
    }

    const student = await db.orm.public.Student
      .include("enrollments", (enrollment) =>
        enrollment
          .where({ status: "ACTIVE" })
          .include("cohort", (cohort) =>
            cohort.include("instructor", (instructor) =>
              instructor.select("userId"),
            ),
          ),
      )
      .first({ id: row.id });

    if (!student) {
      continue;
    }

    const recipients = new Set<string>();
    for (const enrollment of student.enrollments) {
      const instructorUserId = enrollment.cohort!.instructor?.userId;
      if (instructorUserId) {
        recipients.add(instructorUserId);
      }
    }

    if (options.alsoNotifyManagers) {
      const managers = await db.orm.public.User
        .select("id")
        .where((u) =>
          and(
            u.role.in(["SUPER_ADMIN", "ADMIN", "ACADEMIC_COORDINATOR"]),
            u.isActive.eq(true),
            u.deletedAt.isNull(),
          ),
        )
        .all();
      for (const manager of managers) {
        recipients.add(manager.id);
      }
    }

    for (const flag of attentionFlags) {
      const copy = alertCopy[flag];
      for (const userId of recipients) {
        await createNotification({
          userId,
          category: copy.category,
          title: `${row.name} ${copy.title}`,
          detail: row.currentModule
            ? `${row.studentCode} · ${row.currentModule}. Review the academic folder before acting.`
            : `${row.studentCode} needs a review of their academic folder.`,
          href: `/dashboard/students/${row.id}`,
          dedupeKey: `alert-${flag}-${row.id}-${week}`,
          studentId: row.id,
        });
        created += 1;
      }
    }
  }

  return created;
}

/** Snapshot used by the instructor dashboard and administrator overview. */
export async function academicTrackingSummary(cohortIds: string[] | null) {
  const rows = await loadStudentTrackingRows(cohortIds);
  return {
    students: rows.length,
    needsAssessment: rows.filter((row) => row.flags.includes("NEEDS_ASSESSMENT")).length,
    outstandingWork: rows.filter((row) => row.flags.includes("OUTSTANDING_WORK")).length,
    fallingBehind: rows.filter((row) => row.flags.includes("FALLING_BEHIND")).length,
    lowScores: rows.filter((row) => row.flags.includes("LOW_SCORES")).length,
    attendanceConcerns: rows.filter(
      (row) => row.flags.includes("ATTENDANCE_CONCERN"),
    ).length,
    onTrack: rows.filter((row) => row.flags.includes("ON_TRACK")).length,
    rows,
  };
}
