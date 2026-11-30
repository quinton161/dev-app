import { prisma } from "./prisma";

/** Notification categories shared by the engine, the API and the UI. */
export const notificationCategories = [
  "ACADEMIC",
  "ASSESSMENT",
  "PROJECT",
  "CURRICULUM",
  "ATTENDANCE",
  "ACCOUNT",
] as const;

export type NotificationCategory = (typeof notificationCategories)[number];

export const notificationCategoryLabels: Record<NotificationCategory, string> = {
  ACADEMIC: "Academic activity",
  ASSESSMENT: "Assignments & tests",
  PROJECT: "Projects",
  CURRICULUM: "Curriculum",
  ATTENDANCE: "Attendance",
  ACCOUNT: "Account",
};

export type NotificationInput = {
  userId: string;
  category: NotificationCategory;
  title: string;
  detail: string;
  href?: string | null;
  /** Stable key so re-processing the same event never duplicates the alert. */
  dedupeKey: string;
  studentId?: string | null;
  cohortId?: string | null;
};

/**
 * Writes a notification once per (user, dedupeKey). A repeated event keeps the
 * original record, so a notification the reader already dismissed stays
 * dismissed instead of reappearing.
 */
export async function createNotification(input: NotificationInput) {
  try {
    await prisma.notification.upsert({
      where: {
        userId_dedupeKey: { userId: input.userId, dedupeKey: input.dedupeKey },
      },
      create: {
        userId: input.userId,
        category: input.category,
        title: input.title,
        detail: input.detail,
        href: input.href ?? null,
        dedupeKey: input.dedupeKey,
        studentId: input.studentId ?? null,
        cohortId: input.cohortId ?? null,
      },
      update: {},
    });
  } catch (error) {
    console.error("Notification write error:", error);
  }
}

export async function notifyUsers(inputs: NotificationInput[]) {
  for (const input of inputs) {
    await createNotification(input);
  }
}

/** Active student user ids for a cohort, plus the assigned instructor. */
export async function cohortAudience(cohortId: string) {
  const cohort = await prisma.cohort.findUnique({
    where: { id: cohortId },
    select: {
      id: true,
      name: true,
      code: true,
      instructor: { select: { userId: true } },
      enrollments: {
        where: { status: "ACTIVE" },
        select: { student: { select: { id: true, userId: true } } },
      },
    },
  });

  if (!cohort) {
    return null;
  }

  return {
    cohort,
    students: cohort.enrollments.map((enrollment) => enrollment.student),
    instructorUserId: cohort.instructor?.userId ?? null,
  };
}

export async function academicManagerUserIds() {
  const managers = await prisma.user.findMany({
    where: {
      role: { in: ["SUPER_ADMIN", "ADMIN", "ACADEMIC_COORDINATOR"] },
      isActive: true,
      deletedAt: null,
    },
    select: { id: true },
  });

  return managers.map((manager) => manager.id);
}

/* -------------------------------------------------------------------------- */
/*  Event producers                                                            */
/* -------------------------------------------------------------------------- */

export async function notifyAssignmentPublished(assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      title: true,
      kind: true,
      dueAt: true,
      status: true,
      cohortId: true,
    },
  });

  if (!assignment || assignment.status !== "PUBLISHED") {
    return;
  }

  const audience = await cohortAudience(assignment.cohortId);
  if (!audience) {
    return;
  }

  const label =
    assignment.kind === "WEEKLY_TEST"
      ? "Friday test"
      : assignment.kind === "PROJECT"
        ? "Project brief"
        : "Assignment";
  const due = assignment.dueAt.toISOString().slice(0, 10);

  await notifyUsers([
    ...audience.students.map((student) => ({
      userId: student.userId,
      category: "ASSESSMENT" as const,
      title: `${label} published: ${assignment.title}`,
      detail: `Due ${due}. Open your assignments to read the brief and submit.`,
      href: "/dashboard/student/assignments",
      dedupeKey: `assignment-published-${assignment.id}`,
      studentId: student.id,
      cohortId: assignment.cohortId,
    })),
    ...(audience.instructorUserId
      ? [
          {
            userId: audience.instructorUserId,
            category: "ASSESSMENT" as const,
            title: `${label} published for ${audience.cohort.code}`,
            detail: `${assignment.title} is due ${due}.`,
            href: "/dashboard/instructor/assignments",
            dedupeKey: `assignment-published-${assignment.id}`,
            cohortId: assignment.cohortId,
          },
        ]
      : []),
  ]);
}

export async function notifySubmissionReceived(submissionId: string) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      student: {
        select: {
          id: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
      assignment: {
        select: {
          id: true,
          title: true,
          cohortId: true,
          cohort: { select: { code: true, instructor: { select: { userId: true } } } },
        },
      },
    },
  });

  if (!submission) {
    return;
  }

  const instructorUserId = submission.assignment.cohort.instructor?.userId;
  if (!instructorUserId) {
    return;
  }

  const name = `${submission.student.user.firstName} ${submission.student.user.lastName}`.trim();

  await createNotification({
    userId: instructorUserId,
    category: "ASSESSMENT",
    title: `New submission: ${submission.assignment.title}`,
    detail: `${name} submitted work for ${submission.assignment.cohort.code}. It is awaiting marking.`,
    href: "/dashboard/instructor/marking",
    dedupeKey: `submission-${submission.id}`,
    studentId: submission.student.id,
    cohortId: submission.assignment.cohortId,
  });
}

export async function notifyGradeReleased(submissionId: string) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: {
      student: { select: { id: true, userId: true } },
      assignment: { select: { title: true, cohortId: true } },
      grade: { select: { score: true, maxScore: true } },
    },
  });

  if (!submission?.grade) {
    return;
  }

  await createNotification({
    userId: submission.student.userId,
    category: "ASSESSMENT",
    title: `Result published: ${submission.assignment.title}`,
    detail: `You scored ${submission.grade.score}/${submission.grade.maxScore}. Feedback is in your results.`,
    href: "/dashboard/student/results",
    dedupeKey: `grade-${submissionId}-${submission.grade.score}`,
    studentId: submission.student.id,
    cohortId: submission.assignment.cohortId,
  });
}

export async function notifyProjectSubmitted(assessmentId: string) {
  const project = await prisma.projectAssessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      repoUrl: true,
      cohortId: true,
      student: {
        select: {
          id: true,
          user: { select: { firstName: true, lastName: true } },
          enrollments: {
            where: { status: "ACTIVE" },
            select: { cohort: { select: { instructor: { select: { userId: true } } } } },
          },
        },
      },
    },
  });

  if (!project) {
    return;
  }

  const name = `${project.student.user.firstName} ${project.student.user.lastName}`.trim();
  const instructorIds = project.student.enrollments
    .map((enrollment) => enrollment.cohort.instructor?.userId)
    .filter((id): id is string => Boolean(id));

  await notifyUsers(
    [...new Set(instructorIds)].map((userId) => ({
      userId,
      category: "PROJECT" as const,
      title: `GitHub project submitted: ${name}`,
      detail: `A project was submitted for code review. Run the AI review, then approve the score.`,
      href: "/dashboard/instructor/marking",
      dedupeKey: `project-submitted-${project.id}`,
      studentId: project.student.id,
      cohortId: project.cohortId,
    })),
  );
}

export async function notifyProjectReviewed(assessmentId: string) {
  const project = await prisma.projectAssessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      instructorScore: true,
      reviewedAt: true,
      student: { select: { id: true, userId: true } },
      cohortId: true,
    },
  });

  if (!project?.reviewedAt) {
    return;
  }

  await createNotification({
    userId: project.student.userId,
    category: "PROJECT",
    title: "Project review released",
    detail:
      project.instructorScore !== null
        ? `Your instructor scored your project ${project.instructorScore}/100.`
        : "Your instructor has reviewed your project.",
    href: "/dashboard/student/projects",
    dedupeKey: `project-reviewed-${project.id}-${project.reviewedAt.toISOString()}`,
    studentId: project.student.id,
    cohortId: project.cohortId,
  });
}

export async function notifyPlanPublished(planId: string) {
  const plan = await prisma.teachingPlan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      title: true,
      cohortId: true,
      status: true,
      items: { select: { date: true }, orderBy: { date: "asc" }, take: 1 },
    },
  });

  if (!plan || plan.status !== "APPROVED") {
    return;
  }

  const audience = await cohortAudience(plan.cohortId);
  if (!audience) {
    return;
  }

  const managerIds = await academicManagerUserIds();
  const firstLesson = plan.items[0]?.date.toISOString().slice(0, 10);

  await notifyUsers([
    ...audience.students.map((student) => ({
      userId: student.userId,
      category: "ACADEMIC" as const,
      title: `Teaching plan published: ${audience.cohort.code}`,
      detail: firstLesson
        ? `Your lessons for the week beginning ${firstLesson} are on your calendar.`
        : "Your updated teaching plan is on your calendar.",
      href: "/dashboard/calendar",
      dedupeKey: `plan-published-${plan.id}`,
      studentId: student.id,
      cohortId: plan.cohortId,
    })),
    ...(audience.instructorUserId
      ? [
          {
            userId: audience.instructorUserId,
            category: "ACADEMIC" as const,
            title: `Teaching plan published: ${audience.cohort.code}`,
            detail: plan.title,
            href: "/dashboard/teaching-plans",
            dedupeKey: `plan-published-${plan.id}`,
            cohortId: plan.cohortId,
          },
        ]
      : []),
    ...managerIds.map((userId) => ({
      userId,
      category: "ACADEMIC" as const,
      title: `Teaching plan published: ${audience.cohort.code}`,
      detail: plan.title,
      href: "/dashboard/teaching-plans",
      dedupeKey: `plan-published-${plan.id}`,
      cohortId: plan.cohortId,
    })),
  ]);
}

export async function notifyCurriculumUpdated(
  curriculumId: string,
  summary: string,
) {
  const curriculum = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: { id: true, name: true, code: true },
  });

  if (!curriculum) {
    return;
  }

  const [instructors, managers] = await Promise.all([
    prisma.instructor.findMany({
      where: {
        cohorts: {
          some: { teachingPlans: { some: { curriculumId } } },
        },
      },
      select: { userId: true },
    }),
    academicManagerUserIds(),
  ]);

  const recipients = [
    ...instructors.map((instructor) => instructor.userId),
    ...managers,
  ];

  await notifyUsers(
    [...new Set(recipients)].map((userId) => ({
      userId,
      category: "CURRICULUM" as const,
      title: `Curriculum updated: ${curriculum.name}`,
      detail: summary,
      href: "/dashboard/curriculum",
      dedupeKey: `curriculum-${curriculum.id}-${summary}`,
    })),
  );
}

/* -------------------------------------------------------------------------- */
/*  Reads and preferences                                                      */
/* -------------------------------------------------------------------------- */

export type NotificationRow = {
  id: string;
  category: string;
  title: string;
  detail: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
  studentId: string | null;
};

export async function notificationsForUser(
  userId: string,
  options: { limit?: number } = {},
) {
  const preference = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: { mutedCategories: true },
  });
  const muted = preference?.mutedCategories ?? [];

  const [rows, unread, unreadByCategory] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        ...(muted.length > 0 ? { category: { notIn: muted } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: options.limit ?? 100,
      select: {
        id: true,
        category: true,
        title: true,
        detail: true,
        href: true,
        readAt: true,
        createdAt: true,
        studentId: true,
      },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.groupBy({
      by: ["category"],
      where: { userId, readAt: null },
      _count: { _all: true },
    }),
  ]);

  const notifications: NotificationRow[] = rows.map((row) => ({
    id: row.id,
    category: row.category,
    title: row.title,
    detail: row.detail,
    href: row.href,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    studentId: row.studentId,
  }));

  return {
    notifications,
    unread,
    mutedCategories: muted,
    unreadByCategory: Object.fromEntries(
      unreadByCategory.map((group) => [group.category, group._count._all]),
    ) as Record<string, number>,
  };
}

export async function unreadNotificationCount(userId: string) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { readAt: new Date() },
  });

  return result.count > 0;
}

export async function markAllNotificationsRead(
  userId: string,
  category?: string,
) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(category ? { category } : {}) },
    data: { readAt: new Date() },
  });

  return result.count;
}

export async function updateNotificationPreference(
  userId: string,
  mutedCategories: string[],
  emailEnabled: boolean,
) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    create: { userId, mutedCategories, emailEnabled },
    update: { mutedCategories, emailEnabled },
  });
}
