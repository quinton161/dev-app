const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export type GeminiConfiguration =
  | { configured: true; apiKey: string; model: string }
  | { configured: false; reason: "missing-key" | "invalid-model" };

/** Drops the quotes and newline a value picks up when pasted from a .env file. */
function clean(value: string | undefined) {
  return value?.trim().replace(/^["']|["']$/g, "").trim();
}

export function getGeminiConfiguration(): GeminiConfiguration {
  const apiKey = clean(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    return { configured: false, reason: "missing-key" };
  }

  const model = clean(process.env.GEMINI_MODEL) || DEFAULT_GEMINI_MODEL;
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(model)) {
    return { configured: false, reason: "invalid-model" };
  }

  return { configured: true, apiKey, model };
}

/**
 * Generation settings for structured JSON output. Thinking is disabled so the
 * whole output budget goes to the document itself and long plans are not cut
 * off mid-object.
 */
export function jsonGenerationConfig(temperature = 0.1) {
  return {
    temperature,
    responseMimeType: "application/json",
    maxOutputTokens: 16_384,
    thinkingConfig: { thinkingBudget: 0 },
  };
}

export function requestGeminiContent(
  apiKey: string,
  model: string,
  body: unknown,
) {
  return fetch(
    `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    },
  );
}

type GeminiPayload = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
};

export async function readGeminiText(response: Response) {
  const data = (await response.json()) as GeminiPayload;
  return (
    data.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim() ?? ""
  );
}

/**
 * Reads a JSON object from a model reply even when it is wrapped in a markdown
 * fence or surrounded by stray text. Returns null when no object can be read.
 */
export function parseGeminiJson(rawText: string): unknown | null {
  const trimmed = rawText.trim();
  const candidates = [trimmed];

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced?.[1]) {
    candidates.push(fenced[1].trim());
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch {
      // Try the next candidate shape.
    }
  }

  return null;
}
