import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  canActOnCohort,
  instructorProfileFor,
  isAcademicStaff,
} from "@/src/lib/instructor-access";
import { activeHubId, activeHubFilter } from "@/src/lib/hub-access";

const reportSchema = z.object({
  cohortId: z.string().trim().min(1),
  type: z.enum(["DAILY", "WEEKLY"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  topicsPlanned: z.string().max(2000).optional(),
  topicsCovered: z.string().max(2000).optional(),
  practicalWork: z.string().max(2000).optional(),
  participation: z.string().max(2000).optional(),
  achievements: z.string().max(2000).optional(),
  challenges: z.string().max(2000).optional(),
  outstanding: z.string().max(2000).optional(),
  nextSteps: z.string().max(2000).optional(),
});

function splitList(value: string | undefined) {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(/\r?\n|,/)
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  );
}

function startOfWeek(date: Date) {
  const start = new Date(date);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!isAcademicStaff(session.user.role)) {
    return NextResponse.json(
      { message: "You cannot read teaching reports." },
      { status: 403 },
    );
  }

  const url = new URL(request.url);
  const cohortId = url.searchParams.get("cohortId");

  try {
    const instructor =
      session.user.role === UserRole.INSTRUCTOR
        ? await instructorProfileFor(session.user.id)
        : null;
    const hubFilter = await activeHubFilter(session);

    const reports = await prisma.teachingReport.findMany({
      where: {
        cohort: hubFilter,
        ...(instructor ? { instructorId: instructor.id } : {}),
        ...(cohortId ? { cohortId } : {}),
      },
      orderBy: [{ reportDate: "desc" }],
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        instructor: {
          select: { user: { select: { firstName: true, lastName: true } } },
        },
      },
    });

    return NextResponse.json(reports);
  } catch (error) {
    console.error("Teaching report list error:", error);
    return NextResponse.json(
      { message: "Unable to load teaching reports." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (session.user.role !== UserRole.INSTRUCTOR) {
    return NextResponse.json(
      { message: "Only instructors submit teaching reports." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = reportSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the teaching report.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = validation.data;
  const reportDate = new Date(`${data.date}T00:00:00.000Z`);

  if (Number.isNaN(reportDate.getTime())) {
    return NextResponse.json({ message: "Invalid report date." }, { status: 400 });
  }

  try {
    const allowed = await canActOnCohort(
      session.user.role,
      session.user.id,
      data.cohortId,
      await activeHubId(session),
    );
    if (!allowed) {
      return NextResponse.json(
        { message: "You can only report on your own cohorts." },
        { status: 403 },
      );
    }

    const instructor = await instructorProfileFor(session.user.id);
    if (!instructor) {
      return NextResponse.json(
        { message: "Instructor profile not found." },
        { status: 404 },
      );
    }

    const weekStart = startOfWeek(reportDate);

    const topicsCovered = splitList(data.topicsCovered);
    let achievements = data.achievements?.trim() || null;
    let challenges = data.challenges?.trim() || null;
    let outstanding = data.outstanding?.trim() || null;
    let nextSteps = data.nextSteps?.trim() || null;

    if (data.type === "WEEKLY") {
      const weekEnd = new Date(weekStart.getTime() + 6 * 86_400_000);
      const dailyReports = await prisma.teachingReport.findMany({
        where: {
          instructorId: instructor.id,
          cohortId: data.cohortId,
          type: "DAILY",
          reportDate: { gte: weekStart, lte: weekEnd },
        },
        orderBy: { reportDate: "asc" },
      });

      for (const daily of dailyReports) {
        for (const topic of daily.topicsCovered) {
          if (!topicsCovered.includes(topic)) {
            topicsCovered.push(topic);
          }
        }
      }

      const joinDaily = (selector: (report: (typeof dailyReports)[number]) => string | null) =>
        dailyReports
          .map(selector)
          .filter((value): value is string => Boolean(value && value.trim()))
          .join(" ");

      achievements =
        achievements ?? (joinDaily((report) => report.achievements) || null);
      challenges = challenges ?? (joinDaily((report) => report.challenges) || null);
      outstanding =
        outstanding ?? (joinDaily((report) => report.outstanding) || null);
      nextSteps = nextSteps ?? (joinDaily((report) => report.nextSteps) || null);
    }

    const report = await prisma.teachingReport.create({
      data: {
        instructorId: instructor.id,
        cohortId: data.cohortId,
        type: data.type,
        reportDate,
        weekStart: data.type === "WEEKLY" ? weekStart : null,
        topicsPlanned: splitList(data.topicsPlanned),
        topicsCovered,
        practicalWork: data.practicalWork?.trim() || null,
        participation: data.participation?.trim() || null,
        achievements,
        challenges,
        outstanding,
        nextSteps,
        status: "SUBMITTED",
      },
      select: { id: true, type: true, reportDate: true },
    });

    return NextResponse.json(
      {
        message:
          data.type === "WEEKLY"
            ? "Weekly report submitted and summarised from your daily reports."
            : "Daily teaching report submitted.",
        report,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Teaching report submission error:", error);
    return NextResponse.json(
      { message: "Unable to submit the teaching report." },
      { status: 500 },
    );
  }
}
