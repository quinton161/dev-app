import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "./prisma";
import type { UserRole } from "@/src/lib/enums";
import { UserRole as Role } from "@/src/lib/enums";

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
      db.orm.public.Assignment
        .where((assignment) =>
          and(
            assignment.status.eq("PUBLISHED"),
            assignment.dueAt.gte(today),
            assignment.dueAt.lte(weekAhead),
            assignment.cohort.some((cohort) =>
              cohort.enrollments.some((enrollment) =>
                and(
                  enrollment.status.eq("ACTIVE"),
                  enrollment.student.some((student) =>
                    student.userId.eq(userId),
                  ),
                ),
              ),
            ),
            assignment.submissions.none((submission) =>
              submission.student.some((student) => student.userId.eq(userId)),
            ),
          ),
        )
        .orderBy((assignment) => assignment.dueAt.asc())
        .limit(6)
        .select("id", "title", "kind", "dueAt")
        .all(),
      db.orm.public.Grade
        .where((grade) =>
          grade.submission.some((submission) =>
            submission.student.some((student) => student.userId.eq(userId)),
          ),
        )
        .orderBy((grade) => grade.gradedAt.desc())
        .limit(5)
        .select("id", "score", "maxScore", "gradedAt")
        .include("submission", (submission) =>
          submission.include("assignment", (assignment) =>
            assignment.select("id", "title"),
          ),
        )
        .all(),
      db.orm.public.Achievement
        .where((achievement) =>
          achievement.student.some((student) => student.userId.eq(userId)),
        )
        .orderBy((achievement) => achievement.awardedAt.desc())
        .limit(4)
        .select("id", "title", "description", "awardedAt")
        .all(),
      db.orm.public.TeachingPlanItem
        .where((item) =>
          and(
            item.date.gte(today),
            item.date.lte(weekAhead),
            item.plan.some((plan) =>
              and(
                plan.status.eq("APPROVED"),
                plan.cohort.some((cohort) =>
                  cohort.enrollments.some((enrollment) =>
                    and(
                      enrollment.status.eq("ACTIVE"),
                      enrollment.student.some((student) =>
                        student.userId.eq(userId),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        )
        .orderBy([(item) => item.date.asc(), (item) => item.title.asc()])
        .limit(4)
        .select("id", "title", "date")
        .include("plan", (plan) =>
          plan.include("cohort", (cohort) => cohort.select("name")),
        )
        .all(),
      db.orm.public.ProjectAssessment
        .where((project) =>
          and(
            project.student.some((student) => student.userId.eq(userId)),
            project.reviewedAt.isNotNull(),
          ),
        )
        .orderBy((project) => project.reviewedAt.desc())
        .limit(3)
        .select("id", "reviewedAt", "instructorScore")
        .all(),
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
      title: `Result published: ${grade.submission!.assignment!.title}`,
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
      detail: `${shortDate(lesson.date)} · ${lesson.plan!.cohort!.name}`,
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
      db.orm.public.Submission
        .where((submission) =>
          and(
            submission.status.eq("SUBMITTED"),
            submission.assignment!.some((assignment) =>
              assignment.cohort!.some((cohort) =>
                cohort.instructor!.some((instructor) =>
                  instructor.userId.eq(userId),
                ),
              ),
            ),
          ),
        )
        .aggregate((a) => ({ total: a.count() })),
      db.orm.public.TeachingPlanItem
        .where((item) =>
          and(
            item.date.lt(today),
            item.plan.some((plan) =>
              plan.cohort!.some((cohort) =>
                cohort.instructor!.some((instructor) =>
                  instructor.userId.eq(userId),
                ),
              ),
            ),
            item.record.none(),
          ),
        )
        .aggregate((a) => ({ total: a.count() })),
      db.orm.public.ProjectAssessment
        .where((project) =>
          and(
            project.status.neq("REVIEWED"),
            project.student!.some((student) =>
              student.enrollments.some((enrollment) =>
                enrollment.cohort!.some((cohort) =>
                  cohort.instructor!.some((instructor) =>
                    instructor.userId.eq(userId),
                  ),
                ),
              ),
            ),
          ),
        )
        .aggregate((a) => ({ total: a.count() })),
      db.orm.public.Assignment
        .where((assignment) =>
          and(
            assignment.kind.eq("WEEKLY_TEST"),
            assignment.status.eq("PUBLISHED"),
            assignment.dueAt.gte(today),
            assignment.cohort!.some((cohort) =>
              cohort.instructor!.some((instructor) =>
                instructor.userId.eq(userId),
              ),
            ),
          ),
        )
        .orderBy((assignment) => assignment.dueAt.asc())
        .limit(2)
        .select("id", "title", "dueAt")
        .all(),
    ]);

    if (pendingMarking.total > 0) {
      items.push({
        id: "instructor-marking",
        title: `${pendingMarking.total} submission${pendingMarking.total === 1 ? "" : "s"} awaiting marking`,
        detail: "Students are waiting for scores and feedback.",
        href: "/dashboard/instructor/marking",
        tag: "review",
      });
    }
    if (unrecorded.total > 0) {
      items.push({
        id: "instructor-lessons",
        title: `${unrecorded.total} past lesson${unrecorded.total === 1 ? "" : "s"} without a record`,
        detail: "Record what was taught and who attended.",
        href: "/dashboard/instructor/lessons",
        tag: "lesson",
      });
    }
    if (projects.total > 0) {
      items.push({
        id: "instructor-projects",
        title: `${projects.total} project review${projects.total === 1 ? "" : "s"} pending`,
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
        db.orm.public.TeachingPlan
          .where((plan) => plan.status.neq("APPROVED"))
          .aggregate((a) => ({ total: a.count() })),
        db.orm.public.Submission
          .where((submission) => submission.status.eq("SUBMITTED"))
          .aggregate((a) => ({ total: a.count() })),
        db.orm.public.ProjectAssessment
          .where((project) => project.status.neq("REVIEWED"))
          .aggregate((a) => ({ total: a.count() })),
        db.orm.public.TeachingPlanItem
          .where((item) => and(item.date.lt(today), item.record.none()))
          .aggregate((a) => ({ total: a.count() })),
      ]);

    if (pendingPlans.total > 0) {
      items.push({
        id: "plans",
        title: `${pendingPlans.total} teaching plan${pendingPlans.total === 1 ? "" : "s"} awaiting approval`,
        detail: "Review generated weekly plans and approve or withdraw them.",
        href: "/dashboard/teaching-plans",
        tag: "plan",
      });
    }
    if (pendingMarking.total > 0) {
      items.push({
        id: "marking",
        title: `${pendingMarking.total} submission${pendingMarking.total === 1 ? "" : "s"} awaiting marking`,
        detail: "Instructors have not graded this work yet.",
        href: "/dashboard/admin/grades",
        tag: "review",
      });
    }
    if (projects.total > 0) {
      items.push({
        id: "projects",
        title: `${projects.total} project review${projects.total === 1 ? "" : "s"} pending`,
        detail: "GitHub projects still need an instructor score.",
        href: "/dashboard/admin/grades#project-assessments",
        tag: "review",
      });
    }
    if (unrecorded.total > 0) {
      items.push({
        id: "lessons",
        title: `${unrecorded.total} past lesson${unrecorded.total === 1 ? "" : "s"} not recorded`,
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
