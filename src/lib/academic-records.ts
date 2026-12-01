import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "./prisma";
import type { ProjectReview } from "./project-review-types";

/**
 * Academic tracking thresholds. They are deliberately conservative: a single
 * poor result never labels a student as failing, and every flag remains a
 * prompt for an instructor to review rather than an automatic verdict.
 */
export const trackingThresholds = {
  /** Below this average across graded work the student needs a conversation. */
  lowAverageScore: 50,
  /** Attendance rate (present or late over recorded lessons) that raises a flag. */
  lowAttendanceRate: 70,
  /** Consecutive missed deadlines before "falling behind" is raised. */
  missedDeadlineCount: 2,
} as const;

export type AssignmentState =
  | "NOT_SUBMITTED"
  | "AWAITING_ASSESSMENT"
  | "GRADED";

export type AssignmentRecord = {
  id: string;
  title: string;
  kind: string;
  dueAt: string;
  maxScore: number;
  submissionId: string | null;
  submittedAt: string | null;
  repoUrl: string | null;
  score: number | null;
  feedback: string | null;
  state: AssignmentState;
  overdue: boolean;
};

export type ProjectRecord = {
  id: string;
  repoUrl: string;
  scope: string | null;
  scopeRequirements: string[];
  status: string;
  createdAt: string;
  analyzedAt: string | null;
  analysisError: string | null;
  assessment: ProjectReview | null;
  instructorScore: number | null;
  instructorFeedback: string | null;
  reviewedAt: string | null;
};

export type LessonRow = {
  id: string;
  title: string;
  date: string;
  cohortCode: string;
  delivered: boolean;
  lessonStatus: string | null;
  attendance: string | null;
  understanding: string | null;
  challenges: string | null;
  outstanding: string | null;
};

export type ModuleProgress = {
  id: string;
  number: number;
  title: string;
  curriculumName: string;
  topicCount: number;
  coveredTopicCount: number;
  deliveredLessonCount: number;
  outstandingTopics: string[];
};

export type AcademicFlag =
  | "NEEDS_ASSESSMENT"
  | "OUTSTANDING_WORK"
  | "FALLING_BEHIND"
  | "LOW_SCORES"
  | "INCOMPLETE_PROJECTS"
  | "ATTENDANCE_CONCERN"
  | "ON_TRACK";

export const academicFlagLabels: Record<AcademicFlag, string> = {
  NEEDS_ASSESSMENT: "Needs assessment",
  OUTSTANDING_WORK: "Outstanding work",
  FALLING_BEHIND: "Falling behind",
  LOW_SCORES: "Low scores",
  INCOMPLETE_PROJECTS: "Incomplete projects",
  ATTENDANCE_CONCERN: "Attendance concern",
  ON_TRACK: "Progressing normally",
};

export type StudentAcademicRecord = {
  student: {
    id: string;
    studentCode: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    enrolledAt: string;
    specialisation: { id: string; name: string; code: string } | null;
    cohorts: Array<{
      id: string;
      name: string;
      code: string;
      status: string;
      startDate: string;
      endDate: string | null;
      enrollmentStatus: string;
      instructorName: string | null;
    }>;
    instructors: Array<{ name: string; cohortCode: string; cohortId: string }>;
  };
  metrics: {
    attendanceRate: number | null;
    lessonsRecorded: number;
    lessonsAttended: number;
    averageScore: number | null;
    gradedCount: number;
    assignmentsSubmitted: number;
    assignmentsOutstanding: number;
    assignmentsMissing: number;
    projectsAwaitingAssessment: number;
    projectsReviewed: number;
    openInterventions: number;
  };
  flags: AcademicFlag[];
  assignments: AssignmentRecord[];
  projects: ProjectRecord[];
  lessons: LessonRow[];
  upcoming: LessonRow[];
  modules: ModuleProgress[];
  coveredTopics: string[];
  outstandingTopics: string[];
  feedback: Array<{
    id: string;
    kind: string;
    area: string | null;
    body: string;
    authorName: string;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    title: string;
    category: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
  }>;
  interventions: Array<{
    id: string;
    reason: string;
    action: string | null;
    status: string;
    outcome: string | null;
    openedByName: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    description: string | null;
    awardedAt: string;
    awardedByName: string;
  }>;
  nextActions: string[];
};

function isoDate(value: Date) {
  return value.toISOString();
}

function dayOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

function personName(user: { firstName: string; lastName: string }) {
  return `${user.firstName} ${user.lastName}`.trim();
}

/**
 * Loads one student's complete academic record. Every screen that shows a
 * student (folder, marking, monitoring, administrator overview) reads from
 * here so there is a single definition of progress.
 */
export async function loadStudentAcademicRecord(
  studentId: string,
): Promise<StudentAcademicRecord | null> {
  const student = await db.orm.public.Student
    .select("id", "studentCode", "createdAt")
    .include("specialisation", (specialisation) =>
      specialisation.select("id", "name", "code"),
    )
    .include("user", (user) =>
      user.select(
        "firstName",
        "lastName",
        "email",
        "phone",
        "isActive",
        "deletedAt",
      ),
    )
    .include("enrollments", (enrollments) =>
      enrollments
        .orderBy((enrollment) => enrollment.enrolledAt.desc())
        .select("status", "enrolledAt")
        .include("cohort", (cohort) =>
          cohort
            .select("id", "name", "code", "status", "startDate", "endDate")
            .include("instructor", (instructor) =>
              instructor.include("user", (user) =>
                user.select("firstName", "lastName"),
              ),
            ),
        ),
    )
    .first({ id: studentId });

  if (!student) {
    return null;
  }

  const cohortIds = student.enrollments.map((enrollment) => enrollment.cohort!.id);
  const today = new Date();
  const todayStart = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const horizon = new Date(todayStart.getTime() + 14 * 86_400_000);
  const historyFloor = new Date(todayStart.getTime() - 120 * 86_400_000);

  const [
    assignments,
    projects,
    planItems,
    upcomingItems,
    achievements,
    feedback,
    documents,
    interventions,
    curricula,
  ] = await Promise.all([
    cohortIds.length === 0
      ? Promise.resolve([])
      : db.orm.public.Assignment
          .where((assignment) =>
            and(
              assignment.cohortId.in(cohortIds),
              assignment.status.eq("PUBLISHED"),
            ),
          )
          .orderBy((assignment) => assignment.dueAt.desc())
          .select("id", "title", "kind", "dueAt", "maxScore")
          .include("submissions", (submissions) =>
            submissions
              .where({ studentId })
              .select("id", "submittedAt", "repoUrl")
              .include("grade", (grade) =>
                grade.select("score", "feedback", "maxScore"),
              ),
          )
          .all(),
    db.orm.public.ProjectAssessment
      .where({ studentId })
      .orderBy((project) => project.createdAt.desc())
      .select(
        "id",
        "repoUrl",
        "scope",
        "scopeRequirements",
        "status",
        "createdAt",
        "analyzedAt",
        "analysisError",
        "assessmentJson",
        "instructorScore",
        "instructorFeedback",
        "reviewedAt",
      )
      .all(),
    cohortIds.length === 0
      ? Promise.resolve([])
      : db.orm.public.TeachingPlanItem
          .where((item) =>
            and(
              item.plan.some((plan) =>
                and(
                  plan.cohortId.in(cohortIds),
                  plan.status.eq("APPROVED"),
                ),
              ),
              item.date.gte(historyFloor),
              item.date.lte(todayStart),
            ),
          )
          .orderBy((item) => item.date.desc())
          .select("id", "title", "date", "moduleId", "topicId")
          .include("plan", (plan) =>
            plan.include("cohort", (cohort) => cohort.select("code")),
          )
          .include("record", (record) =>
            record
              .select("status", "understanding", "challenges", "outstanding")
              .include("attendance", (attendance) =>
                attendance.where({ studentId }).select("status"),
              ),
          )
          .all(),
    cohortIds.length === 0
      ? Promise.resolve([])
      : db.orm.public.TeachingPlanItem
          .where((item) =>
            and(
              item.plan.some((plan) =>
                and(
                  plan.cohortId.in(cohortIds),
                  plan.status.eq("APPROVED"),
                ),
              ),
              item.date.gte(todayStart),
              item.date.lte(horizon),
            ),
          )
          .orderBy((item) => item.date.asc())
          .limit(10)
          .select("id", "title", "date", "isAssessment")
          .include("plan", (plan) =>
            plan.include("cohort", (cohort) => cohort.select("code")),
          )
          .all(),
    db.orm.public.Achievement
      .where({ studentId })
      .orderBy((achievement) => achievement.awardedAt.desc())
      .select("id", "title", "description", "awardedAt")
      .include("awardedBy", (awardedBy) =>
        awardedBy.select("firstName", "lastName"),
      )
      .all(),
    db.orm.public.InstructorFeedback
      .where({ studentId })
      .orderBy((entry) => entry.createdAt.desc())
      .select("id", "kind", "area", "body", "createdAt")
      .include("author", (author) => author.select("firstName", "lastName"))
      .all(),
    db.orm.public.StudentDocument
      .where({ studentId })
      .orderBy((document) => document.createdAt.desc())
      .select(
        "id",
        "title",
        "category",
        "fileName",
        "mimeType",
        "sizeBytes",
        "createdAt",
      )
      .all(),
    db.orm.public.AcademicIntervention
      .where({ studentId })
      .orderBy((intervention) => intervention.createdAt.desc())
      .select("id", "reason", "action", "status", "outcome", "createdAt", "resolvedAt")
      .include("openedBy", (openedBy) =>
        openedBy.select("firstName", "lastName"),
      )
      .all(),
    db.orm.public.Curriculum
      .where((curriculum) =>
        and(
          curriculum.archivedAt.isNull(),
          or(
            curriculum.type.eq("CRASH_COURSE"),
            ...(student.specialisation
              ? [
                  and(
                    curriculum.type.eq("SPECIALISATION"),
                    curriculum.code.eq(student.specialisation.code),
                  ),
                ]
              : []),
          ),
        ),
      )
      .orderBy([(curriculum) => curriculum.type.asc(), (curriculum) => curriculum.name.asc()])
      .select("id", "name", "type")
      .include("modules", (modules) =>
        modules
          .where({ archivedAt: null })
          .orderBy((module) => module.number.asc())
          .select("id", "number", "title")
          .include("topics", (topics) =>
            topics
              .where({ archivedAt: null })
              .orderBy((topic) => topic.number.asc())
              .select("id", "title"),
          ),
      )
      .all(),
  ]);

  const assignmentRecords: AssignmentRecord[] = assignments.map((assignment) => {
    const submission = assignment.submissions[0] ?? null;
    const graded = submission?.grade ?? null;
    return {
      id: assignment.id,
      title: assignment.title,
      kind: assignment.kind,
      dueAt: isoDate(assignment.dueAt),
      maxScore: assignment.maxScore,
      submissionId: submission?.id ?? null,
      submittedAt: submission ? isoDate(submission.submittedAt) : null,
      repoUrl: submission?.repoUrl ?? null,
      score: graded?.score ?? null,
      feedback: graded?.feedback ?? null,
      state: graded
        ? "GRADED"
        : submission
          ? "AWAITING_ASSESSMENT"
          : "NOT_SUBMITTED",
      overdue: !submission && assignment.dueAt < todayStart,
    };
  });

  const lessons: LessonRow[] = planItems.map((item) => ({
    id: item.id,
    title: item.title,
    date: dayOnly(item.date),
    cohortCode: item.plan!.cohort!.code,
    delivered: item.record?.status === "COMPLETED",
    lessonStatus: item.record?.status ?? null,
    attendance: item.record?.attendance[0]?.status ?? null,
    understanding: item.record?.understanding ?? null,
    challenges: item.record?.challenges ?? null,
    outstanding: item.record?.outstanding ?? null,
  }));

  const gradedScores = assignmentRecords.filter(
    (record) => record.score !== null && record.maxScore > 0,
  );
  const averageScore =
    gradedScores.length === 0
      ? null
      : Math.round(
          gradedScores.reduce(
            (total, record) =>
              total + (record.score! / Math.max(1, record.maxScore)) * 100,
            0,
          ) / gradedScores.length,
        );

  const recordedLessons = lessons.filter((lesson) => lesson.attendance !== null);
  const attended = recordedLessons.filter(
    (lesson) => lesson.attendance === "PRESENT" || lesson.attendance === "LATE",
  ).length;
  const attendanceRate =
    recordedLessons.length === 0
      ? null
      : Math.round((attended / recordedLessons.length) * 100);

  const assignmentsSubmitted = assignmentRecords.filter(
    (record) => record.state !== "NOT_SUBMITTED",
  ).length;
  const assignmentsOutstanding = assignmentRecords.filter(
    (record) => record.state === "AWAITING_ASSESSMENT",
  ).length;
  const assignmentsMissing = assignmentRecords.filter(
    (record) => record.overdue,
  ).length;
  const projectsAwaitingAssessment = projects.filter(
    (project) => !project.reviewedAt,
  ).length;
  const projectsReviewed = projects.filter((project) => project.reviewedAt).length;

  // Topic coverage comes from delivered lessons, so "covered" means a teacher
  // actually recorded the topic rather than the student merely being enrolled.
  const deliveredTopicIds = new Set(
    planItems
      .filter((item) => item.record?.status === "COMPLETED" && item.topicId)
      .map((item) => item.topicId as string),
  );
  const deliveredModuleIds = new Set(
    planItems
      .filter((item) => item.record?.status === "COMPLETED" && item.moduleId)
      .map((item) => item.moduleId as string),
  );

  const modules: ModuleProgress[] = curricula.flatMap((curriculum) =>
    curriculum.modules.map((module) => {
      const coveredTopics = module.topics.filter((topic) =>
        deliveredTopicIds.has(topic.id),
      );
      return {
        id: module.id,
        number: module.number,
        title: module.title,
        curriculumName: curriculum.name,
        topicCount: module.topics.length,
        coveredTopicCount: coveredTopics.length,
        deliveredLessonCount: deliveredModuleIds.has(module.id) ? 1 : 0,
        outstandingTopics: module.topics
          .filter((topic) => !deliveredTopicIds.has(topic.id))
          .map((topic) => topic.title),
      };
    }),
  );

  const coveredTopics = modules.flatMap((module) =>
    module.outstandingTopics.length === module.topicCount
      ? []
      : module.outstandingTopics.length === 0
        ? [module.title]
        : [],
  );
  const outstandingTopics = modules.flatMap((module) =>
    module.outstandingTopics.map((topic) => `${module.number}. ${topic}`),
  );

  const flags: AcademicFlag[] = [];
  if (assignmentsOutstanding > 0 || projectsAwaitingAssessment > 0) {
    flags.push("NEEDS_ASSESSMENT");
  }
  if (assignmentsMissing > 0) {
    flags.push("OUTSTANDING_WORK");
  }
  if (assignmentsMissing >= trackingThresholds.missedDeadlineCount) {
    flags.push("FALLING_BEHIND");
  }
  if (
    averageScore !== null &&
    gradedScores.length >= 2 &&
    averageScore < trackingThresholds.lowAverageScore
  ) {
    flags.push("LOW_SCORES");
  }
  if (
    attendanceRate !== null &&
    recordedLessons.length >= 3 &&
    attendanceRate < trackingThresholds.lowAttendanceRate
  ) {
    flags.push("ATTENDANCE_CONCERN");
  }
  if (projects.some((project) => !project.reviewedAt && !project.scope)) {
    flags.push("INCOMPLETE_PROJECTS");
  }
  if (flags.length === 0) {
    flags.push("ON_TRACK");
  }

  const nextActions: string[] = [];
  if (assignmentsMissing > 0) {
    nextActions.push(
      `Submit ${assignmentsMissing} overdue assignment${assignmentsMissing === 1 ? "" : "s"}.`,
    );
  }
  if (assignmentsOutstanding > 0) {
    nextActions.push(
      `Wait for marking on ${assignmentsOutstanding} submitted item${assignmentsOutstanding === 1 ? "" : "s"}.`,
    );
  }
  if (projectsAwaitingAssessment > 0) {
    nextActions.push(
      `${projectsAwaitingAssessment} GitHub project${projectsAwaitingAssessment === 1 ? "" : "s"} awaiting assessment.`,
    );
  }
  if (outstandingTopics.length > 0) {
    nextActions.push(
      `${outstandingTopics.length} curriculum topic${outstandingTopics.length === 1 ? "" : "s"} not yet delivered.`,
    );
  }
  if (attendanceRate !== null && attendanceRate < trackingThresholds.lowAttendanceRate) {
    nextActions.push(`Attendance is ${attendanceRate}% — arrange a check-in.`);
  }
  if (averageScore !== null && averageScore < trackingThresholds.lowAverageScore) {
    nextActions.push(`Average score is ${averageScore}% — plan targeted support.`);
  }
  if (nextActions.length === 0) {
    nextActions.push("No outstanding academic actions. Keep the current plan.");
  }

  const instructors = student.enrollments
    .map((enrollment) => ({
      name: enrollment.cohort!.instructor
        ? personName(enrollment.cohort!.instructor!.user!)
        : null,
      cohortCode: enrollment.cohort!.code,
      cohortId: enrollment.cohort!.id,
    }))
    .filter(
      (entry): entry is { name: string; cohortCode: string; cohortId: string } =>
        Boolean(entry.name),
    );

  return {
    student: {
      id: student.id,
      studentCode: student.studentCode,
      firstName: student.user!.firstName,
      lastName: student.user!.lastName,
      email: student.user!.email,
      phone: student.user!.phone,
      isActive: student.user!.isActive && !student.user!.deletedAt,
      enrolledAt: isoDate(student.createdAt),
      specialisation: student.specialisation,
      cohorts: student.enrollments.map((enrollment) => ({
        id: enrollment.cohort!.id,
        name: enrollment.cohort!.name,
        code: enrollment.cohort!.code,
        status: enrollment.cohort!.status,
        startDate: isoDate(enrollment.cohort!.startDate),
        endDate: enrollment.cohort!.endDate
          ? isoDate(enrollment.cohort!.endDate)
          : null,
        enrollmentStatus: enrollment.status,
        instructorName: enrollment.cohort!.instructor
          ? personName(enrollment.cohort!.instructor!.user!)
          : null,
      })),
      instructors,
    },
    metrics: {
      attendanceRate,
      lessonsRecorded: recordedLessons.length,
      lessonsAttended: attended,
      averageScore,
      gradedCount: gradedScores.length,
      assignmentsSubmitted,
      assignmentsOutstanding,
      assignmentsMissing,
      projectsAwaitingAssessment,
      projectsReviewed,
      openInterventions: interventions.filter(
        (intervention) => intervention.status === "OPEN",
      ).length,
    },
    flags,
    assignments: assignmentRecords,
    projects: projects.map((project) => ({
      id: project.id,
      repoUrl: project.repoUrl,
      scope: project.scope,
      scopeRequirements: (project.scopeRequirements ?? []) as string[],
      status: project.status,
      createdAt: isoDate(project.createdAt),
      analyzedAt: project.analyzedAt ? isoDate(project.analyzedAt) : null,
      analysisError: project.analysisError,
      assessment: (project.assessmentJson as ProjectReview | null) ?? null,
      instructorScore: project.instructorScore,
      instructorFeedback: project.instructorFeedback,
      reviewedAt: project.reviewedAt ? isoDate(project.reviewedAt) : null,
    })),
    lessons,
    upcoming: upcomingItems.map((item) => ({
      id: item.id,
      title: item.title,
      date: dayOnly(item.date),
      cohortCode: item.plan!.cohort!.code,
      delivered: false,
      lessonStatus: item.isAssessment ? "FRIDAY_TEST" : "PLANNED",
      attendance: null,
      understanding: null,
      challenges: null,
      outstanding: null,
    })),
    modules,
    coveredTopics,
    outstandingTopics,
    feedback: feedback.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      area: entry.area,
      body: entry.body,
      authorName: personName(entry.author!),
      createdAt: isoDate(entry.createdAt),
    })),
    documents: documents.map((document) => ({
      id: document.id,
      title: document.title,
      category: document.category,
      fileName: document.fileName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
      createdAt: isoDate(document.createdAt),
    })),
    interventions: interventions.map((intervention) => ({
      id: intervention.id,
      reason: intervention.reason,
      action: intervention.action,
      status: intervention.status,
      outcome: intervention.outcome,
      openedByName: personName(intervention.openedBy!),
      createdAt: isoDate(intervention.createdAt),
      resolvedAt: intervention.resolvedAt
        ? isoDate(intervention.resolvedAt)
        : null,
    })),
    achievements: achievements.map((achievement) => ({
      id: achievement.id,
      title: achievement.title,
      description: achievement.description,
      awardedAt: isoDate(achievement.awardedAt),
      awardedByName: personName(achievement.awardedBy!),
    })),
    nextActions,
  };
}

/** Compact row for cohort lists and the administrator overview. */
export type StudentTrackingRow = {
  id: string;
  studentCode: string;
  name: string;
  initials: string;
  email: string;
  isActive: boolean;
  cohortIds: string[];
  cohortCodes: string[];
  specialisation: string | null;
  currentModule: string | null;
  moduleProgress: number | null;
  attendanceRate: number | null;
  averageScore: number | null;
  assignmentsSubmitted: number;
  assignmentsOutstanding: number;
  assignmentsMissing: number;
  projectsAwaitingAssessment: number;
  latestResult: { title: string; score: number; maxScore: number } | null;
  flags: AcademicFlag[];
};

export async function loadStudentTrackingRows(
  cohortIds: string[] | null,
): Promise<StudentTrackingRow[]> {
  const students = await db.orm.public.Student
    .select("id")
    .where((student) =>
      and(
        student.user!.some((user) => user.deletedAt.isNull()),
        ...(cohortIds === null
          ? []
          : [
              or(
                student.enrollments.some((enrollment) =>
                  enrollment.cohortId.in(cohortIds),
                ),
                student.enrollments.none(),
              ),
            ]),
      ),
    )
    .orderBy([(student) => student.user!.lastName.asc(), (student) => student.studentCode.asc()])
    .all();

  const rows: StudentTrackingRow[] = [];

  for (const student of students) {
    const record = await loadStudentAcademicRecord(student.id);
    if (!record) {
      continue;
    }

    const latestGraded = record.assignments
      .filter((assignment) => assignment.score !== null)
      .sort((a, b) => b.dueAt.localeCompare(a.dueAt))[0];

    const activeModule =
      record.modules.find((module) => module.coveredTopicCount < module.topicCount) ??
      record.modules[record.modules.length - 1] ??
      null;

    rows.push({
      id: record.student.id,
      studentCode: record.student.studentCode,
      name: `${record.student.firstName} ${record.student.lastName}`.trim(),
      initials:
        `${record.student.firstName.charAt(0)}${record.student.lastName.charAt(0)}`.toUpperCase(),
      email: record.student.email,
      isActive: record.student.isActive,
      cohortIds: record.student.cohorts
        .filter((cohort) => cohort.enrollmentStatus === "ACTIVE")
        .map((cohort) => cohort.id),
      cohortCodes: record.student.cohorts
        .filter((cohort) => cohort.enrollmentStatus === "ACTIVE")
        .map((cohort) => cohort.code),
      specialisation: record.student.specialisation?.name ?? null,
      currentModule: activeModule
        ? `Module ${activeModule.number}: ${activeModule.title}`
        : null,
      moduleProgress: activeModule
        ? activeModule.topicCount === 0
          ? 0
          : Math.round(
              (activeModule.coveredTopicCount / activeModule.topicCount) * 100,
            )
        : null,
      attendanceRate: record.metrics.attendanceRate,
      averageScore: record.metrics.averageScore,
      assignmentsSubmitted: record.metrics.assignmentsSubmitted,
      assignmentsOutstanding: record.metrics.assignmentsOutstanding,
      assignmentsMissing: record.metrics.assignmentsMissing,
      projectsAwaitingAssessment: record.metrics.projectsAwaitingAssessment,
      latestResult: latestGraded
        ? {
            title: latestGraded.title,
            score: latestGraded.score!,
            maxScore: latestGraded.maxScore,
          }
        : null,
      flags: record.flags,
    });
  }

  return rows;
}
