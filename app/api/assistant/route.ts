import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { consumeRateLimit } from "@/src/lib/rate-limit";
import {
  ASSISTANT_MAX_MESSAGE_LENGTH,
  ASSISTANT_MAX_TURNS,
  assistantSystemPrompt,
} from "@/src/lib/assistant";
import {
  getGeminiConfiguration,
  readGeminiText,
  requestGeminiContent,
} from "@/src/lib/gemini";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(ASSISTANT_MAX_MESSAGE_LENGTH),
});

const requestSchema = z.object({
  messages: z.array(messageSchema).min(1).max(ASSISTANT_MAX_TURNS),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  const configuration = getGeminiConfiguration();
  if (!configuration.configured) {
    const message =
      configuration.reason === "missing-key"
        ? "The assistant is not configured yet. Add GEMINI_API_KEY to the server environment."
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

  const validation = requestSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Please shorten your message and try again." },
      { status: 400 },
    );
  }

  const messages = validation.data.messages;
  if (messages[messages.length - 1]?.role !== "user") {
    return NextResponse.json(
      { message: "The last message must be your question." },
      { status: 400 },
    );
  }

  const withinLimit = await consumeRateLimit({
    scope: "assistant",
    identifier: session.user.id,
    limit: 60,
    windowMs: 60 * 60 * 1000,
  });
  if (!withinLimit) {
    return NextResponse.json(
      { message: "You have reached the assistant limit. Try again later." },
      { status: 429 },
    );
  }

  try {
    const response = await requestGeminiContent(
      configuration.apiKey,
      configuration.model,
      {
        systemInstruction: {
          parts: [
            {
              text: assistantSystemPrompt(
                session.user.role,
                session.user.name ?? "",
              ),
            },
          ],
        },
        contents: messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.text }],
        })),
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1024,
          thinkingConfig: { thinkingBudget: 0 },
        },
      },
    );

    if (!response.ok) {
      console.error("Assistant Gemini request failed:", response.status);
      return NextResponse.json(
        { message: "The assistant could not answer. Please try again." },
        { status: 502 },
      );
    }

    const reply = await readGeminiText(response);
    if (!reply) {
      return NextResponse.json(
        { message: "The assistant returned an empty answer. Please retry." },
        { status: 502 },
      );
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("Assistant error:", error);
    return NextResponse.json(
      { message: "The assistant is unavailable right now. Please retry." },
      { status: 500 },
    );
  }
}
