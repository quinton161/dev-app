import { db } from "./prisma";

/**
 * The signed-in student's learning context: profile, specialisation with
 * modules and topics, and the cohorts they are actively enrolled in.
 * Students never receive another student's record from this helper.
 */
export async function getStudentProfile(userId: string) {
  return db.orm.public.Student
    .include("user", (user) =>
      user.select("firstName", "lastName", "email", "timeZone"),
    )
    .include("specialisation", (specialisation) =>
      specialisation
        .select("id", "name", "code", "type")
        .include("modules", (modules) =>
          modules
            .orderBy((m) => m.number.asc())
            .select("id", "number", "title", "description")
            .include("topics", (topics) =>
              topics.orderBy((t) => t.number.asc()).select("id", "number", "title"),
            ),
        ),
    )
    .include("enrollments", (enrollments) =>
      enrollments
        .where({ status: "ACTIVE" })
        .orderBy((enrollment) => enrollment.enrolledAt.desc())
        .select("id", "enrolledAt")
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
    .where({ userId })
    .first();
}

export type StudentProfile = NonNullable<
  Awaited<ReturnType<typeof getStudentProfile>>
>;

export function activeCohortIds(profile: StudentProfile) {
  return profile.enrollments.map((enrollment) => enrollment.cohort!.id);
}

export function activeCohortNames(profile: StudentProfile) {
  return profile.enrollments.map((enrollment) => enrollment.cohort!.name);
}

export function curriculumTopicIds(profile: StudentProfile) {
  return (
    profile.specialisation?.modules.flatMap((module) =>
      module.topics.map((topic) => topic.id),
    ) ?? []
  );
}
