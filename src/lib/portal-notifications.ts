import { prisma } from "./prisma";
import type { UserRole } from "@/src/generated/prisma/enums";
import { UserRole as Role } from "@/src/generated/prisma/enums";

export type PortalNotification = {
  id: string;
  title: string;
  detail: string;
  href: string;
  tag: "due" | "result" | "lesson" | "achievement" | "review" | "plan";
  date?: string;
};

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function shortDate(value: Date) {
  return value.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

async function studentNotifications(userId: string): Promise<PortalNotification[]> {
  const today = utcDay();
  const weekAhead = new Date(today.getTime() + 7 * 86_400_000);

  const [dueAssignments, graded, achievements, lessons, projects] =
    await Promise.all([
      prisma.assignment.findMany({
        where: {
          status: "PUBLISHED",
          dueAt: { gte: today, lte: weekAhead },
          cohort: {
            enrollments: { some: { status: "ACTIVE", student: { userId } } },
          },
          submissions: { none: { student: { userId } } },
        },
        orderBy: { dueAt: "asc" },
        take: 6,
        select: { id: true, title: true, kind: true, dueAt: true },
      }),
      prisma.grade.findMany({
        where: { submission: { student: { userId } } },
        orderBy: { gradedAt: "desc" },
        take: 5,
        select: {
          id: true,
          score: true,
          maxScore: true,
          gradedAt: true,
          submission: {
            select: {
              assignment: { select: { id: true, title: true } },
            },
          },
        },
      }),
      prisma.achievement.findMany({
        where: { student: { userId } },
        orderBy: { awardedAt: "desc" },
        take: 4,
        select: {
          id: true,
          title: true,
          description: true,
          awardedAt: true,
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { gte: today, lte: weekAhead },
          plan: {
            status: "APPROVED",
            cohort: {
              enrollments: { some: { status: "ACTIVE", student: { userId } } },
            },
          },
        },
        orderBy: [{ date: "asc" }, { title: "asc" }],
        take: 4,
        select: {
          id: true,
          title: true,
          date: true,
          plan: { select: { cohort: { select: { name: true } } } },
        },
      }),
      prisma.projectAssessment.findMany({
        where: { student: { userId }, reviewedAt: { not: null } },
        orderBy: { reviewedAt: "desc" },
        take: 3,
        select: {
          id: true,
          reviewedAt: true,
          instructorScore: true,
        },
      }),
    ]);

  const items: PortalNotification[] = [];

  for (const assignment of dueAssignments) {
    const percentage = Math.round(
      (assignment.dueAt.getTime() - Date.now()) / 86_400_000,
    );
    items.push({
      id: `due-${assignment.id}`,
      title:
        assignment.kind === "WEEKLY_TEST"
          ? `Friday test due: ${assignment.title}`
          : `Due soon: ${assignment.title}`,
      detail:
        assignment.dueAt < today
          ? "The deadline has passed and no submission is recorded."
          : `Deadline ${shortDate(assignment.dueAt)}${
              percentage <= 2 ? " — submit your work now." : "."
            }`,
      href: "/dashboard/student/assignments",
      tag: "due",
      date: assignment.dueAt.toISOString(),
    });
  }

  for (const grade of graded) {
    const percent = Math.round((grade.score / Math.max(1, grade.maxScore)) * 100);
    items.push({
      id: `grade-${grade.id}`,
      title: `Result published: ${grade.submission.assignment.title}`,
      detail: `You scored ${grade.score}/${grade.maxScore} (${percent}%). Feedback is available in your results.`,
      href: "/dashboard/student/results",
      tag: "result",
      date: grade.gradedAt.toISOString(),
    });
  }

  for (const achievement of achievements) {
    items.push({
      id: `achievement-${achievement.id}`,
      title: `Achievement: ${achievement.title}`,
      detail: achievement.description ?? "A new milestone was recorded for you.",
      href: "/dashboard/student/progress#achievements",
      tag: "achievement",
      date: achievement.awardedAt.toISOString(),
    });
  }

  for (const lesson of lessons) {
    items.push({
      id: `lesson-${lesson.id}`,
      title: `Upcoming lesson: ${lesson.title}`,
      detail: `${shortDate(lesson.date)} · ${lesson.plan.cohort.name}`,
      href: "/dashboard/student",
      tag: "lesson",
      date: lesson.date.toISOString(),
    });
  }

  for (const project of projects) {
    items.push({
      id: `project-${project.id}`,
      title: "Project review published",
      detail:
        project.instructorScore !== null
          ? `Your instructor scored your project ${project.instructorScore}/100.`
          : "Your instructor has reviewed your project.",
      href: "/dashboard/student/projects",
      tag: "review",
      date: project.reviewedAt?.toISOString(),
    });
  }

  return items.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

async function staffNotifications(
  role: UserRole,
  userId: string,
): Promise<PortalNotification[]> {
  const today = utcDay();
  const items: PortalNotification[] = [];

  if (role === Role.INSTRUCTOR) {
    const [pendingMarking, unrecorded, projects, tests] = await Promise.all([
      prisma.submission.count({
        where: {
          status: "SUBMITTED",
          assignment: { cohort: { instructor: { userId } } },
        },
      }),
      prisma.teachingPlanItem.count({
        where: {
          date: { lt: today },
          plan: { cohort: { instructor: { userId } } },
          record: { is: null },
        },
      }),
      prisma.projectAssessment.count({
        where: {
          status: { not: "REVIEWED" },
          student: {
            enrollments: { some: { cohort: { instructor: { userId } } } },
          },
        },
      }),
      prisma.assignment.findMany({
        where: {
          kind: "WEEKLY_TEST",
          status: "PUBLISHED",
          dueAt: { gte: today },
          cohort: { instructor: { userId } },
        },
        orderBy: { dueAt: "asc" },
        take: 2,
        select: { id: true, title: true, dueAt: true },
      }),
    ]);

    if (pendingMarking > 0) {
      items.push({
        id: "instructor-marking",
        title: `${pendingMarking} submission${pendingMarking === 1 ? "" : "s"} awaiting marking`,
        detail: "Students are waiting for scores and feedback.",
        href: "/dashboard/instructor/marking",
        tag: "review",
      });
    }
    if (unrecorded > 0) {
      items.push({
        id: "instructor-lessons",
        title: `${unrecorded} past lesson${unrecorded === 1 ? "" : "s"} without a record`,
        detail: "Record what was taught and who attended.",
        href: "/dashboard/instructor/lessons",
        tag: "lesson",
      });
    }
    if (projects > 0) {
      items.push({
        id: "instructor-projects",
        title: `${projects} project review${projects === 1 ? "" : "s"} pending`,
        detail: "Review the project and release a final score.",
        href: "/dashboard/instructor/marking",
        tag: "review",
      });
    }
    for (const test of tests) {
      items.push({
        id: `test-${test.id}`,
        title: `Friday test scheduled: ${test.title}`,
        detail: shortDate(test.dueAt),
        href: "/dashboard/instructor/assignments",
        tag: "due",
        date: test.dueAt.toISOString(),
      });
    }
  } else {
    const [pendingPlans, pendingMarking, projects, unrecorded] =
      await Promise.all([
        prisma.teachingPlan.count({ where: { status: { not: "APPROVED" } } }),
        prisma.submission.count({ where: { status: "SUBMITTED" } }),
        prisma.projectAssessment.count({ where: { status: { not: "REVIEWED" } } }),
        prisma.teachingPlanItem.count({
          where: { date: { lt: today }, record: { is: null } },
        }),
      ]);

    if (pendingPlans > 0) {
      items.push({
        id: "plans",
        title: `${pendingPlans} teaching plan${pendingPlans === 1 ? "" : "s"} awaiting approval`,
        detail: "Review generated weekly plans and approve or withdraw them.",
        href: "/dashboard/teaching-plans",
        tag: "plan",
      });
    }
    if (pendingMarking > 0) {
      items.push({
        id: "marking",
        title: `${pendingMarking} submission${pendingMarking === 1 ? "" : "s"} awaiting marking`,
        detail: "Instructors have not graded this work yet.",
        href: "/dashboard/admin/grades",
        tag: "review",
      });
    }
    if (projects > 0) {
      items.push({
        id: "projects",
        title: `${projects} project review${projects === 1 ? "" : "s"} pending`,
        detail: "GitHub projects still need an instructor score.",
        href: "/dashboard/admin/grades#project-assessments",
        tag: "review",
      });
    }
    if (unrecorded > 0) {
      items.push({
        id: "lessons",
        title: `${unrecorded} past lesson${unrecorded === 1 ? "" : "s"} not recorded`,
        detail: "Delivery records are missing for scheduled lessons.",
        href: "/dashboard/admin/analytics",
        tag: "lesson",
      });
    }
  }

  return items;
}

export async function notificationsForUser(
  role: UserRole,
  userId: string,
): Promise<PortalNotification[]> {
  if (role === Role.STUDENT) {
    return studentNotifications(userId);
  }

  return staffNotifications(role, userId);
}
