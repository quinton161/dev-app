import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        message:
          "GEMINI_API_KEY is not configured. Add it to .env to enable AI assessment generation.",
      },
      { status: 503 },
    );
  }

  const { planId } = await params;
  try {
    const plan = await prisma.teachingPlan.findFirst({
      where: {
        id: planId,
        cohort: {
          ...(await activeHubFilter(authorization.session)),
          ...(authorization.session.user.role === "INSTRUCTOR"
            ? { instructor: { userId: authorization.session.user.id } }
            : {}),
        },
      },
      include: { items: { orderBy: { date: "asc" } } },
    });

    if (!plan) {
      return NextResponse.json(
        { message: "Teaching plan not found." },
        { status: 404 },
      );
    }

    const weekTopics = plan.items
      .map((item) => `- ${item.title}: ${item.objectives.join("; ")}`)
      .join("\n");

    const prompt = `You are an expert assessment designer. Create a Friday weekly assessment based on the topics taught this week.

Week topics:
${weekTopics}

Return ONLY valid JSON (no markdown, no code fences) with this shape:
{
  "title": "Weekly Assessment - <week>",
  "questions": [
    {
      "number": 1,
      "type": "multiple_choice or short_answer or coding",
      "question": "Question text",
      "options": ["A", "B", "C", "D"],
      "answer": "correct answer",
      "points": 5
    }
  ],
  "totalPoints": 50
}

Rules:
- Include 8-10 questions mixing multiple choice, short answer, and coding.
- Questions must reflect the material actually covered this week.
- multiple_choice questions must include an "options" array; short_answer/coding may omit it.
- Do not include any text outside the JSON object.`;

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error("Gemini assessment error:", errorText);
      return NextResponse.json(
        { message: "AI assessment generation failed." },
        { status: 502 },
      );
    }

    const geminiData = (await geminiResponse.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const rawText =
      geminiData.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    let assessment: unknown;
    try {
      assessment = JSON.parse(rawText);
    } catch {
      const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenced) {
        assessment = JSON.parse(fenced[1].trim());
      } else {
        throw new Error("Invalid JSON from Gemini");
      }
    }

    // Store on the Friday item (last item), or create one.
    const fridayItem =
      plan.items.find((item) =>
        /assess|review|friday/i.test(item.title),
      ) ?? plan.items[plan.items.length - 1];

    if (!fridayItem) {
      return NextResponse.json(
        { message: "No plan items found to attach the assessment." },
        { status: 400 },
      );
    }

    const updated = await prisma.teachingPlanItem.update({
      where: { id: fridayItem.id },
      data: { assessmentJson: assessment as never },
      select: { id: true, title: true },
    });

    return NextResponse.json({
      message: "Friday assessment generated successfully.",
      itemId: updated.id,
      assessment,
    });
  } catch (error) {
    console.error("Assessment generation error:", error);
    return NextResponse.json(
      { message: "Unable to generate the assessment." },
      { status: 500 },
    );
  }
}