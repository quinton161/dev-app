import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { UserRole } from "@/src/generated/prisma/enums";
import { defaultLessonTimestamps } from "@/src/lib/lesson-schedule";
import {
  getGeminiConfiguration,
  jsonGenerationConfig,
  parseGeminiJson,
  readGeminiText,
  requestGeminiContent,
} from "@/src/lib/gemini";
import { activeHubFilter } from "@/src/lib/hub-access";

const generateSchema = z.object({
  cohortId: z.string().trim().min(1),
  curriculumId: z.string().trim().min(1),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const generatedPlanSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  items: z
    .array(
      z.strictObject({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        title: z.string().trim().min(1).max(200),
        objectives: z.array(z.string().trim().min(1).max(500)).max(30),
        activities: z.array(z.string().trim().min(1).max(500)).max(30),
      }),
    )
    .min(5)
    .max(10),
});

export async function GET(request: Request) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const url = new URL(request.url);
  const cohortId = url.searchParams.get("cohortId");
  try {
    const hubFilter = await activeHubFilter(authorization.session);
    const where =
      authorization.session.user.role === UserRole.INSTRUCTOR
        ? {
            cohort: {
              ...hubFilter,
              instructor: { userId: authorization.session.user.id },
              ...(cohortId ? { id: cohortId } : {}),
            },
          }
        : cohortId
          ? { cohortId, cohort: hubFilter }
          : { cohort: hubFilter };
    const plans = await prisma.teachingPlan.findMany({
      where,
      orderBy: { weekStart: "desc" },
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
        items: { orderBy: { date: "asc" } },
      },
    });
    return NextResponse.json(plans);
  } catch (error) {
    console.error("Teaching plan list error:", error);
    return NextResponse.json(
      { message: "Unable to load teaching plans." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const configuration = getGeminiConfiguration();
  if (!configuration.configured) {
    const message =
      configuration.reason === "missing-key"
        ? "GEMINI_API_KEY is not configured. Add it to .env to enable AI planning."
        : "GEMINI_MODEL contains an invalid model name.";
    return NextResponse.json({ message }, { status: 503 });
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

  const validation = generateSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the teaching plan details.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { cohortId, curriculumId, weekStart } = validation.data;
  const requestedWeekStart = new Date(`${weekStart}T00:00:00.000Z`);
  if (
    Number.isNaN(requestedWeekStart.getTime()) ||
    requestedWeekStart.toISOString().slice(0, 10) !== weekStart ||
    requestedWeekStart.getUTCDay() !== 1
  ) {
    return NextResponse.json(
      { message: "Week start must be a valid Monday." },
      { status: 400 },
    );
  }

  try {
    const hubFilter = await activeHubFilter(authorization.session);
    const [cohort, curriculum] = await Promise.all([
      prisma.cohort.findFirst({
        where: {
          id: cohortId,
          ...hubFilter,
          ...(authorization.session.user.role === UserRole.INSTRUCTOR
            ? { instructor: { userId: authorization.session.user.id } }
            : {}),
        },
        select: {
          id: true,
          hubId: true,
          name: true,
          code: true,
          timeZone: true,
          instructorId: true,
          instructor: { select: { userId: true } },
        },
      }),
      prisma.curriculum.findFirst({
        where: { id: curriculumId, ...hubFilter },
        select: {
          id: true,
          hubId: true,
          name: true,
          type: true,
          modules: {
            orderBy: { number: "asc" },
            select: {
              id: true,
              number: true,
              title: true,
              description: true,
              learningOutcomes: true,
              topics: {
                orderBy: { number: "asc" },
                select: {
                  id: true,
                  number: true,
                  title: true,
                  description: true,
                  learningOutcomes: true,
                },
              },
            },
          },
        },
      }),
    ]);

    if (!cohort) {
      return NextResponse.json(
        { message: "Cohort not found." },
        { status: 404 },
      );
    }
    if (
      authorization.session.user.role === UserRole.INSTRUCTOR &&
      cohort.instructor?.userId !== authorization.session.user.id
    ) {
      return NextResponse.json(
        { message: "You can only create plans for cohorts assigned to you." },
        { status: 403 },
      );
    }
    if (!curriculum) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }
    if (curriculum.hubId !== cohort.hubId) {
      return NextResponse.json(
        { message: "Choose a curriculum from the cohort's hub." },
        { status: 400 },
      );
    }

    const curriculumSummary = curriculum.modules
      .map((m) => {
        const topics = m.topics
          .map((t) => `    - Topic ${m.number}.${t.number}: ${t.title}`)
          .join("\n");
        return `  Module ${m.number}: ${m.title}\n${topics}`;
      })
      .join("\n");

    const prompt = `You are an expert teaching planner. Create a weekly teaching plan for the cohort "${cohort.name}" following the curriculum "${curriculum.name}".

Curriculum structure:
${curriculumSummary}

The week starts on ${weekStart} (Monday). Generate a daily plan for Monday through Thursday (learning/practical) and Friday (weekly assessment review). 

Return ONLY valid JSON (no markdown, no code fences) with this shape:
{
  "title": "Week of ${weekStart} - ${curriculum.name}",
  "items": [
    {
      "date": "YYYY-MM-DD",
      "title": "Lesson title",
      "objectives": ["objective 1", "objective 2"],
      "activities": ["activity 1", "activity 2"]
    }
  ]
}

Rules:
- One item per day (Monday-Friday), exactly 5 items total, in date order.
- When the curriculum lists no modules or topics, plan a beginner crash-course week for the cohort's course instead of refusing.
- Monday-Thursday: teaching new content with practical activities.
- Friday: weekly assessment and review of the week's material.
- objectives and activities are arrays of short strings.
- Do not include any text outside the JSON object.`;

    let geminiResponse: Response;
    try {
      geminiResponse = await requestGeminiContent(
        configuration.apiKey,
        configuration.model,
        {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: jsonGenerationConfig(0.3),
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return NextResponse.json(
          { message: "Gemini took too long to create the plan. Please retry." },
          { status: 504 },
        );
      }
      throw error;
    }

    if (!geminiResponse.ok) {
      console.error("Gemini teaching-plan request failed:", {
        status: geminiResponse.status,
        model: configuration.model,
      });
      return NextResponse.json(
        {
          message:
            "Gemini could not create the plan. Check the rotated API key, model, quota, and try again.",
        },
        { status: 502 },
      );
    }

    const rawText = await readGeminiText(geminiResponse);
    const parsed = parseGeminiJson(rawText);
    if (!parsed) {
      return NextResponse.json(
        { message: "Gemini returned an unreadable plan. Please retry." },
        { status: 502 },
      );
    }

    const generatedPlan = generatedPlanSchema.safeParse(parsed);
    if (!generatedPlan.success) {
      console.error("Gemini teaching-plan output was rejected:", {
        issues: generatedPlan.error.issues.slice(0, 20).map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
      return NextResponse.json(
        {
          message:
            "Gemini returned a plan with an invalid structure. Please retry.",
        },
        { status: 502 },
      );
    }

    // The teaching week is chosen by the instructor, so the five lessons are
    // placed on Monday to Friday of that week in the order they were written.
    const expectedDates = Array.from({ length: 5 }, (_, index) => {
      const date = new Date(requestedWeekStart);
      date.setUTCDate(date.getUTCDate() + index);
      return date.toISOString().slice(0, 10);
    });
    const ordered = [...generatedPlan.data.items].sort((a, b) =>
      a.date.localeCompare(b.date),
    );

    if (ordered.length < expectedDates.length) {
      return NextResponse.json(
        {
          message: `Gemini returned ${ordered.length} lesson(s) instead of five. Please retry.`,
        },
        { status: 502 },
      );
    }

    const items = ordered
      .slice(0, expectedDates.length)
      .map((item, index) => ({ ...item, date: expectedDates[index]! }));

    const plan = await prisma.teachingPlan.create({
      data: {
        cohortId,
        curriculumId,
        instructorId: cohort.instructorId,
        title: generatedPlan.data.title,
        weekStart: requestedWeekStart,
        status: "DRAFT",
        items: {
          create: items.map((item) => {
            const isFriday = new Date(
              `${item.date}T00:00:00.000Z`,
            ).getUTCDay() === 5;
            const timeZone = cohort.timeZone || "Africa/Harare";
            const times = defaultLessonTimestamps(item.date, isFriday, timeZone);

            return {
              date: new Date(`${item.date}T00:00:00.000Z`),
              title: item.title,
              objectives: item.objectives,
              activities: item.activities,
              isAssessment: isFriday,
              startMinutes: times.startMinutes,
              endMinutes: times.endMinutes,
              timeZone,
              startsAtUtc: times.startsAtUtc,
              endsAtUtc: times.endsAtUtc,
              status: "PLANNED",
            };
          }),
        },
      },
      include: { items: { orderBy: { date: "asc" } } },
    });

    return NextResponse.json(
      {
        message:
          "Teaching plan draft generated. It is not published and needs administrator approval.",
        plan,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Teaching plan generation error:", error);
    return NextResponse.json(
      { message: "Unable to generate the teaching plan." },
      { status: 500 },
    );
  }
}