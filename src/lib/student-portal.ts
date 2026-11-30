import { prisma } from "./prisma";

/**
 * The signed-in student's learning context: profile, specialisation with
 * modules and topics, and the cohorts they are actively enrolled in.
 * Students never receive another student's record from this helper.
 */
export async function getStudentProfile(userId: string) {
  return prisma.student.findUnique({
    where: { userId },
    select: {
      id: true,
      studentCode: true,
      createdAt: true,
      user: {
        select: { firstName: true, lastName: true, email: true, timeZone: true },
      },
      specialisation: {
        select: {
          id: true,
          name: true,
          code: true,
          type: true,
          modules: {
            orderBy: { number: "asc" },
            select: {
              id: true,
              number: true,
              title: true,
              description: true,
              topics: {
                orderBy: { number: "asc" },
                select: { id: true, number: true, title: true },
              },
            },
          },
        },
      },
      enrollments: {
        where: { status: "ACTIVE" },
        orderBy: { enrolledAt: "desc" },
        select: {
          id: true,
          enrolledAt: true,
          cohort: {
            select: {
              id: true,
              name: true,
              code: true,
              status: true,
              startDate: true,
              endDate: true,
              instructor: {
                select: {
                  user: {
                    select: { firstName: true, lastName: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

export type StudentProfile = NonNullable<
  Awaited<ReturnType<typeof getStudentProfile>>
>;

export function activeCohortIds(profile: StudentProfile) {
  return profile.enrollments.map((enrollment) => enrollment.cohort.id);
}

export function activeCohortNames(profile: StudentProfile) {
  return profile.enrollments.map((enrollment) => enrollment.cohort.name);
}

export function curriculumTopicIds(profile: StudentProfile) {
  return (
    profile.specialisation?.modules.flatMap((module) =>
      module.topics.map((topic) => topic.id),
    ) ?? []
  );
}
