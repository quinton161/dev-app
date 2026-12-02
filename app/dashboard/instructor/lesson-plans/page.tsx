import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import {
  instructorProfileFor,
  teachingRoles,
} from "@/src/lib/instructor-access";
import { parseStoredReview } from "@/src/lib/lesson-plan-draft";
import { prisma } from "@/src/lib/prisma";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  INSTITUTION_TIME_ZONE,
  TIME_ZONE_OPTIONS,
} from "@/src/lib/time-zone";
import { PageFrame, PageHeader } from "@/src/components/uhms/primitives";
import { LessonPlanWorkspace } from "./lesson-plan-workspace";

export default async function LessonPlanUploadPage() {
  const session = await requireRole(teachingRoles);
  const hubFilter = await activeHubFilter(session);
  const instructor =
    session.user.role === UserRole.INSTRUCTOR
      ? await instructorProfileFor(session.user.id)
      : null;

  const cohortWhere = {
    ...hubFilter,
    ...(instructor ? { instructorId: instructor.id } : {}),
  };

  const [cohorts, curricula, uploads, account] = await Promise.all([
    prisma.cohort.findMany({
      where: cohortWhere,
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, timeZone: true },
    }),
    prisma.curriculum.findMany({
      where: { ...hubFilter, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
    prisma.lessonPlanUpload.findMany({
      where: Object.keys(hubFilter).length
        ? {
            AND: [
              {
                OR: [
                  { cohort: hubFilter },
                  { curriculum: hubFilter },
                  { uploadedBy: hubFilter },
                ],
              },
              ...(instructor
                ? [
                    {
                      OR: [
                        { uploadedById: session.user.id },
                        { cohort: { instructorId: instructor.id } },
                      ],
                    },
                  ]
                : []),
            ],
          }
        : instructor
          ? {
              OR: [
                { uploadedById: session.user.id },
                { cohort: { instructorId: instructor.id } },
              ],
            }
          : {},
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        originalName: true,
        status: true,
        version: true,
        weekStart: true,
        timeZone: true,
        createdAt: true,
        extractedAt: true,
        publishedAt: true,
        errorMessage: true,
        planId: true,
        extractedJson: true,
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timeZone: true },
    }),
  ]);

  const reviews: Record<string, ReturnType<typeof parseStoredReview>> = {};
  for (const upload of uploads) {
    if (upload.status === "REVIEW_READY") {
      const parsed = parseStoredReview(upload.extractedJson);
      if (parsed) {
        reviews[upload.id] = parsed;
      }
    }
  }

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Instructor workspace"
        title="Upload a lesson plan"
        description="Upload the plan you already use. UHMS reads the document, matches it to the approved curriculum, checks the calendar for clashes and prepares a draft schedule for your review. Nothing reaches students until you approve it."
      />

      <LessonPlanWorkspace
        cohorts={cohorts}
        curricula={curricula}
        timeZones={TIME_ZONE_OPTIONS}
        viewerTimeZone={
          account?.timeZone && account.timeZone.length > 0
            ? account.timeZone
            : INSTITUTION_TIME_ZONE
        }
        initialUploads={uploads.map((upload) => ({
          id: upload.id,
          originalName: upload.originalName,
          status: upload.status,
          version: upload.version,
          weekStart: upload.weekStart?.toISOString().slice(0, 10) ?? null,
          timeZone: upload.timeZone,
          createdAt: upload.createdAt.toISOString(),
          extractedAt: upload.extractedAt?.toISOString() ?? null,
          publishedAt: upload.publishedAt?.toISOString() ?? null,
          errorMessage: upload.errorMessage,
          planId: upload.planId,
          cohort: upload.cohort,
          curriculum: upload.curriculum,
        }))}
        initialReviews={reviews}
      />
    </PageFrame>
  );
}
