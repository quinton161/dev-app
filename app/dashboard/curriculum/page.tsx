import { CurriculumType, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { canManageCurriculum } from "@/src/lib/curriculum-access";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import CurriculumDocuments, {
  type CurriculumDocumentRow,
} from "./curriculum-documents";
import CurriculumWorkspace, {
  type CurriculumData,
  type StudentCurriculumOption,
} from "./curriculum-workspace";
import {
  DashboardPageHeader,
} from "../dashboard-foundations";
import { PageFrame } from "@/src/components/uhms/primitives";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
];

export default async function CurriculumPage() {
  const session = await requireRole(allowedRoles);
  const canManage = canManageCurriculum(session.user.role);
  const hubFilter = await activeHubFilter(session);
  const [curriculumRecords, studentRecords, documentRecords] = await Promise.all([
    prisma.curriculum.findMany({
      where: {
        ...hubFilter,
        ...(canManage
          ? {}
          : {
            isActive: true,
            OR: [
              { type: CurriculumType.CRASH_COURSE },
              { students: { some: { userId: session.user.id } } },
            ],
          }),
      },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        description: true,
        isActive: true,
        archivedAt: true,
        modules: {
          orderBy: { number: "asc" },
          select: {
            id: true,
            number: true,
            title: true,
            description: true,
            learningOutcomes: true,
            archivedAt: true,
            topics: {
              orderBy: { number: "asc" },
              select: {
                id: true,
                number: true,
                title: true,
                description: true,
                learningOutcomes: true,
                archivedAt: true,
              },
            },
          },
        },
      },
    }),
    canManage
      ? prisma.student.findMany({
          where: { user: hubFilter },
          orderBy: [
            { user: { lastName: "asc" } },
            { studentCode: "asc" },
          ],
          select: {
            id: true,
            studentCode: true,
            specialisationId: true,
            specialisation: { select: { name: true } },
            user: { select: { firstName: true, lastName: true } },
          },
        })
      : Promise.resolve([]),
    canManage
      ? prisma.curriculumDocument.findMany({
          where: { uploadedBy: hubFilter },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            extractedAt: true,
            extractedJson: true,
            uploadedBy: {
              select: { firstName: true, lastName: true, email: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  const curricula: CurriculumData[] = curriculumRecords.map((curriculum) => ({
    ...curriculum,
    archivedAt: curriculum.archivedAt
      ? curriculum.archivedAt.toISOString()
      : null,
    modules: curriculum.modules.map((module) => ({
      ...module,
      archivedAt: module.archivedAt ? module.archivedAt.toISOString() : null,
      topics: module.topics.map((topic) => ({
        ...topic,
        archivedAt: topic.archivedAt ? topic.archivedAt.toISOString() : null,
      })),
    })),
  }));
  const students: StudentCurriculumOption[] = studentRecords.map((student) => ({
    id: student.id,
    studentCode: student.studentCode,
    firstName: student.user.firstName,
    lastName: student.user.lastName,
    specialisationId: student.specialisationId,
    specialisationName: student.specialisation?.name ?? null,
  }));
  const documents: CurriculumDocumentRow[] = documentRecords.map((document) => ({
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    extractedAt: document.extractedAt?.toISOString() ?? null,
  }));

  return (
    <PageFrame maxWidth="6xl">
      <DashboardPageHeader
        eyebrow="Academic management"
        title="Curriculum"
        description="Every student follows the shared Crash Course in Modules 1–3. Students selected for a Specialisation continue from Module 4 onward."
      />

      {canManage && <CurriculumDocuments documents={documents} />}
      <CurriculumWorkspace
        curricula={curricula}
        students={students}
        canManage={canManage}
      />
    </PageFrame>
  );
}