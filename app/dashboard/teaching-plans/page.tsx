import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import { canManageCurriculum } from "@/src/lib/curriculum-access";
import { academicApproverRoles } from "@/src/lib/assignment-access";
import TeachingPlansWorkspace from "./teaching-plans-workspace";
import { DashboardPageHeader } from "../dashboard-foundations";
import { PageFrame } from "@/src/components/uhms/primitives";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
];

export default async function TeachingPlansPage() {
  return TeachingPlansContent();
}

async function TeachingPlansContent() {
  const session = await requireRole(allowedRoles);
  const hubFilter = await activeHubFilter(session);
  const canManage = canManageCurriculum(session.user.role);
  const canApprove = academicApproverRoles.includes(session.user.role);
  const instructorScope =
    session.user.role === UserRole.INSTRUCTOR
      ? { instructor: { userId: session.user.id } }
      : {};
  const cohortScope = { ...hubFilter, ...instructorScope };

  const [cohorts, curricula, plans] = await Promise.all([
    prisma.cohort.findMany({
      where: cohortScope,
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
    prisma.curriculum.findMany({
      where: { ...hubFilter, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
    prisma.teachingPlan.findMany({
      where:
        session.user.role === UserRole.INSTRUCTOR
          ? { cohort: cohortScope }
          : { cohort: hubFilter },
      orderBy: { weekStart: "desc" },
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
        items: { orderBy: { date: "asc" } },
      },
    }),
  ]);

  return (
    <PageFrame maxWidth="6xl">
        <DashboardPageHeader
          eyebrow="Academic management"
          title="Teaching plans"
          description="Generate AI-assisted weekly teaching plans, review the lessons and approve them for publication."
        />
        <TeachingPlansWorkspace
          cohorts={cohorts}
          curricula={curricula}
          plans={plans.map((plan) => ({
            ...plan,
            weekStart: plan.weekStart.toISOString(),
            items: plan.items.map((item) => ({
              ...item,
              date: item.date.toISOString(),
            })),
          }))}
          canManage={canManage}
          canApprove={canApprove}
        />
    </PageFrame>
  );
}
