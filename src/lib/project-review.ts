import { z } from "zod";
import { prisma } from "./prisma";
import {
  requirementStatuses,
  type ProjectRequirement,
  type ProjectReview,
} from "./project-review-types";
import {
  getGeminiConfiguration,
  jsonGenerationConfig,
  parseGeminiJson,
  readGeminiText,
  requestGeminiContent,
} from "./gemini";

/**
 * Reads a student's project scope and the actual source code behind their GitHub
 * repository and asks the AI model to check one against the other. The result is
 * evidence for the instructor's review, not a final grade: only an instructor
 * score released through the review endpoint reaches the student as a result.
 */

export {
  requirementStatuses,
  type ProjectRequirement,
  type ProjectReview,
  type RequirementStatus,
} from "./project-review-types";

export class ProjectReviewError extends Error {
  constructor(
    message: string,
    readonly status = 422,
  ) {
    super(message);
    this.name = "ProjectReviewError";
  }
}

const MAX_FILES = 16;
const MAX_FILE_CHARS = 6_000;
const MAX_TOTAL_CHARS = 45_000;
const MAX_TREE_ENTRIES = 400;
const MAX_README_CHARS = 6_000;

const sourceExtensions =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|rb|go|java|kt|kts|php|cs|rs|swift|vue|svelte|astro|html|css|scss|sass|sql|prisma|graphql|md|json|yml|yaml|toml)$/i;
const ignoredPath =
  /(^|\/)(node_modules|\.next|\.nuxt|dist|build|out|vendor|coverage|\.git|__pycache__|venv|\.venv|target|bin|obj|\.idea|\.vscode|Pods)(\/|$)/i;
const ignoredFile =
  /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb|composer\.lock|Gemfile\.lock|\.min\.(js|css)$|\.map$|\.snap$|\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|eot|mp4|pdf)$)/i;
const highSignalPath =
  /(^|\/)(src|app|lib|server|api|components|pages|routes|controllers|models|services|hooks|config|schema|prisma|tests?|__tests__)(\/|$)/i;

export function parseGithubRepoUrl(
  value: string,
): { owner: string; repo: string } | null {
  try {
    const parsed = new URL(value.trim());
    if (!/(^|\.)github\.com$/i.test(parsed.hostname)) {
      return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) {
      return null;
    }
    const repo = parts[1].replace(/\.git$/i, "");
    if (!/^[\w.-]+$/.test(parts[0]) || !/^[\w.-]+$/.test(repo)) {
      return null;
    }
    return { owner: parts[0], repo };
  } catch {
    return null;
  }
}

export type ProjectSource = {
  owner: string;
  repo: string;
  description: string | null;
  language: string | null;
  licence: string | null;
  stars: number;
  commitSha: string | null;
  readme: string;
  fileTree: string;
  fileCount: number;
  files: Array<{ path: string; content: string }>;
};

function githubHeaders(accept = "application/vnd.github+json") {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "UHMS-Project-Review",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function getGithub(url: string, accept?: string) {
  return fetch(url, {
    headers: githubHeaders(accept),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
}

function isReadableSource(path: string) {
  if (ignoredPath.test(path) || ignoredFile.test(path)) {
    return false;
  }
  return sourceExtensions.test(path);
}

function sourcePriority(path: string, index: number) {
  let score = highSignalPath.test(path) ? 6 : 0;
  if (/(^|\/)(README|readme)\.(md|txt)?$/i.test(path)) score += 2;
  if (/(^|\/)(package\.json|requirements\.txt|pom\.xml|composer\.json|go\.mod|Cargo\.toml|pyproject\.toml)$/i.test(path)) {
    score += 3;
  }
  const depth = path.split("/").length;
  score += Math.max(0, 4 - depth);
  // Keep the original tree order stable for equal scores.
  return score * 10_000 - index;
}

export async function fetchProjectSource(repoUrl: string): Promise<ProjectSource> {
  const parsed = parseGithubRepoUrl(repoUrl);
  if (!parsed) {
    throw new ProjectReviewError(
      "Submit a public GitHub repository URL, for example https://github.com/you/project.",
      400,
    );
  }

  const { owner, repo } = parsed;
  const base = `https://api.github.com/repos/${owner}/${repo}`;

  const metaResponse = await getGithub(base);
  if (metaResponse.status === 404) {
    throw new ProjectReviewError(
      `GitHub could not find ${owner}/${repo}. Check the URL and make sure the repository is public.`,
      404,
    );
  }
  if (metaResponse.status === 403 || metaResponse.status === 429) {
    throw new ProjectReviewError(
      "GitHub's API rate limit stopped this review. Add a GITHUB_TOKEN to .env and try again.",
      503,
    );
  }
  if (!metaResponse.ok) {
    throw new ProjectReviewError(
      "GitHub could not be reached for this repository. Try again shortly.",
      502,
    );
  }

  const meta = (await metaResponse.json()) as {
    description?: string | null;
    language?: string | null;
    license?: { name?: string } | null;
    stargazers_count?: number;
    default_branch?: string;
    size?: number;
  };

  const treeResponse = await getGithub(
    `${base}/git/trees/${encodeURIComponent(meta.default_branch || "HEAD")}?recursive=1`,
  );

  let commitSha: string | null = null;
  let blobs: Array<{ path: string; type: string }> = [];
  if (treeResponse.ok) {
    const tree = (await treeResponse.json()) as {
      sha?: string;
      tree?: Array<{ path: string; type: string }>;
    };
    commitSha = tree.sha ?? null;
    blobs = (tree.tree ?? []).filter((entry) => entry.type === "blob");
  }

  const fileCount = blobs.length;
  const fileTree = blobs
    .slice(0, MAX_TREE_ENTRIES)
    .map((entry) => entry.path)
    .join("\n");

  let readme = "";
  const readmeResponse = await getGithub(`${base}/readme`, "application/vnd.github.raw");
  if (readmeResponse.ok) {
    readme = (await readmeResponse.text()).slice(0, MAX_README_CHARS);
  }

  const candidates = blobs
    .map((entry, index) => ({ path: entry.path, index }))
    .filter((entry) => isReadableSource(entry.path))
    .map((entry) => ({
      path: entry.path,
      score: sourcePriority(entry.path, entry.index),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_FILES);

  const ref = commitSha || meta.default_branch || "HEAD";
  const files: Array<{ path: string; content: string }> = [];
  let budget = MAX_TOTAL_CHARS;

  for (const candidate of candidates) {
    if (budget <= 0) break;
    try {
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(
        ref,
      )}/${candidate.path
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/")}`;
      const response = await fetch(rawUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) continue;
      const text = (await response.text()).slice(0, Math.min(MAX_FILE_CHARS, budget));
      if (!text.trim()) continue;
      budget -= text.length;
      files.push({ path: candidate.path, content: text });
    } catch {
      // A single unreadable file must not fail the whole review.
    }
  }

  return {
    owner,
    repo,
    description: meta.description ?? null,
    language: meta.language ?? null,
    licence: meta.license?.name ?? null,
    stars: meta.stargazers_count ?? 0,
    commitSha,
    readme,
    fileTree,
    fileCount,
    files,
  };
}

const aiReviewSchema = z.object({
  summary: z.string().trim().min(1, "summary is required").max(2_000),
  overview: z.string().trim().max(3_000).catch(""),
  requirements: z
    .array(
      z.object({
        requirement: z.string().trim().min(1).max(300),
        status: z.enum(requirementStatuses).catch("UNVERIFIABLE"),
        evidence: z.string().trim().max(1_200).catch(""),
        file: z.string().trim().max(300).nullish(),
      }),
    )
    .max(20)
    .catch([]),
  strengths: z.array(z.string().trim().min(1).max(500)).max(10).catch([]),
  improvements: z.array(z.string().trim().min(1).max(500)).max(10).catch([]),
  missingArtifacts: z.array(z.string().trim().min(1).max(200)).max(15).catch([]),
  codeQuality: z.coerce.number().min(0).max(100).catch(50),
  documentation: z.coerce.number().min(0).max(100).catch(50),
  functionality: z.coerce.number().min(0).max(100).catch(50),
  overallScore: z.coerce.number().min(0).max(100).catch(50),
  feedback: z.string().trim().min(1, "feedback is required").max(4_000),
});

function buildPrompt(
  source: ProjectSource,
  scope: string,
  requirements: string[],
) {
  const requirementBlock =
    requirements.length > 0
      ? requirements.map((entry, index) => `${index + 1}. ${entry}`).join("\n")
      : "(none supplied — derive 5 to 8 checkable requirements from the scope below)";

  const files = source.files
    .map((file) => `--- FILE: ${file.path} ---\n${file.content}`)
    .join("\n\n");

  return `You are a senior code reviewer marking a student's software project for a coding bootcamp.
Your job: check whether the delivered code actually does what the student said their project does.

STUDENT'S PROJECT SCOPE (this is the specification you must check against):
"""
${scope}
"""

REQUIREMENTS TO VERIFY (one checklist entry per numbered item):
${requirementBlock}

REPOSITORY FACTS
Owner/repo: ${source.owner}/${source.repo}
Description: ${source.description ?? "none"}
Primary language: ${source.language ?? "unknown"}
Licence: ${source.licence ?? "none"}
Stars: ${source.stars}
Files in repository: ${source.fileCount}
Commit reviewed: ${source.commitSha ?? "default branch"}

FILE TREE (first ${MAX_TREE_ENTRIES} entries):
${source.fileTree || "(empty repository)"}

README:
${source.readme || "(no README)"}

SOURCE FILES YOU WERE GIVEN (${source.files.length} of ${source.fileCount}). These are the ONLY code files you may cite:
${files || "(no readable source files were found)"}

HOW TO JUDGE
- Only state what the supplied files show. Never invent a file, framework, route or feature.
- "MET" means you saw the implementation in the supplied code and can point at it.
- "PARTIAL" means some of it exists but key parts are absent, stubbed, commented out or incomplete.
- "MISSING" means nothing in the supplied code implements it.
- "UNVERIFIABLE" means the evidence is outside the files you were given (for example a database, a deployment, or a file that was not supplied).
- Every "evidence" must quote or name something concrete from the code (a function, route, component, table, or the file path). Keep it under 240 characters.
- "file" must be one of the supplied file paths exactly, or null when there is no single file.
- "missingArtifacts" lists files, folders or components the scope implies that cannot be found, for example "no auth middleware", "no tests", "no database schema/migrations".
- Scores are 0-100 integers: codeQuality (structure, typing, error handling), documentation (README and code comments), functionality (how much of the scope is demonstrably built).
- overallScore must reflect the evidence, not effort or ambition.
- "feedback" is written directly to the student: specific, actionable, and it names files.

Return ONE JSON object and nothing else, in exactly this shape:
{
  "summary": "two sentences on what this project is and how far it goes",
  "overview": "what the codebase actually contains: architecture, entry points, stack",
  "requirements": [
    { "requirement": "the requirement in the student's terms", "status": "MET | PARTIAL | MISSING | UNVERIFIABLE", "evidence": "what in the code proves it", "file": "path or null" }
  ],
  "strengths": ["..."],
  "improvements": ["..."],
  "missingArtifacts": ["..."],
  "codeQuality": 0,
  "documentation": 0,
  "functionality": 0,
  "overallScore": 0,
  "feedback": "..."
}`;
}

function scopeMatchFrom(requirements: ProjectRequirement[]) {
  const checkable = requirements.filter(
    (item) => item.status !== "UNVERIFIABLE",
  );
  if (checkable.length === 0) return null;
  const score = checkable.reduce((total, item) => {
    if (item.status === "MET") return total + 1;
    if (item.status === "PARTIAL") return total + 0.5;
    return total;
  }, 0);
  return Math.round((score / checkable.length) * 100);
}

function onlyKnownFiles(
  file: string | null | undefined,
  files: ProjectSource["files"],
) {
  if (!file) return null;
  const match = files.find((entry) => entry.path === file.trim());
  if (match) return match.path;
  const suffix = files.find((entry) => entry.path.endsWith(file.trim()));
  return suffix ? suffix.path : null;
}

async function requestReview(
  apiKey: string,
  model: string,
  source: ProjectSource,
  scope: string,
  requirements: string[],
): Promise<Omit<ProjectReview, "filesReviewed" | "fileCount" | "commitSha" | "model" | "generatedAt">> {
  const response = await requestGeminiContent(apiKey, model, {
    contents: [{ parts: [{ text: buildPrompt(source, scope, requirements) }] }],
    generationConfig: jsonGenerationConfig(0.1),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Project review Gemini error:", response.status, detail.slice(0, 500));
    throw new ProjectReviewError(
      "The AI reviewer could not complete this request. Try again in a moment.",
      502,
    );
  }

  const raw = await readGeminiText(response);
  const parsed = parseGeminiJson(raw);
  if (!parsed) {
    console.error("Project review returned unreadable JSON:", raw.slice(0, 500));
    throw new ProjectReviewError(
      "The AI reviewer returned an unreadable response. Try again.",
      502,
    );
  }

  const validation = aiReviewSchema.safeParse(parsed);
  if (!validation.success) {
    console.error(
      "Project review JSON failed validation:",
      JSON.stringify(validation.error.flatten()).slice(0, 800),
    );
    throw new ProjectReviewError(
      "The AI reviewer returned an incomplete report. Try again.",
      502,
    );
  }

  const data = validation.data;
  const requirementsOut: ProjectRequirement[] = data.requirements.map((item) => ({
    requirement: item.requirement,
    status: item.status,
    evidence: item.evidence,
    file: onlyKnownFiles(item.file, source.files),
  }));

  return {
    summary: data.summary,
    overview: data.overview,
    requirements: requirementsOut,
    scopeMatch: scopeMatchFrom(requirementsOut),
    strengths: data.strengths,
    improvements: data.improvements,
    missingArtifacts: data.missingArtifacts,
    codeQuality: Math.round(data.codeQuality),
    documentation: Math.round(data.documentation),
    functionality: Math.round(data.functionality),
    overallScore: Math.round(data.overallScore),
    feedback: data.feedback,
  };
}

export async function analyzeProjectAssessment(assessmentId: string): Promise<ProjectReview> {
  const configuration = getGeminiConfiguration();
  if (!configuration.configured) {
    throw new ProjectReviewError(
      configuration.reason === "missing-key"
        ? "AI project review is not configured. Add GEMINI_API_KEY to .env and restart the app."
        : "The configured GEMINI_MODEL is not a valid model name.",
      503,
    );
  }

  const assessment = await prisma.projectAssessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      repoUrl: true,
      scope: true,
      scopeRequirements: true,
      status: true,
    },
  });

  if (!assessment) {
    throw new ProjectReviewError("Project submission not found.", 404);
  }

  const scope = assessment.scope?.trim();
  if (!scope) {
    throw new ProjectReviewError(
      "This project has no scope description, so there is nothing to check the code against. Ask the student to describe what the project is meant to do.",
      400,
    );
  }

  try {
    const source = await fetchProjectSource(assessment.repoUrl);
    const review = await requestReview(
      configuration.apiKey,
      configuration.model,
      source,
      scope,
      assessment.scopeRequirements,
    );

    const complete: ProjectReview = {
      ...review,
      filesReviewed: source.files.map((file) => file.path),
      fileCount: source.fileCount,
      commitSha: source.commitSha,
      model: configuration.model,
      generatedAt: new Date().toISOString(),
    };

    await prisma.projectAssessment.update({
      where: { id: assessment.id },
      data: {
        assessmentJson: complete as never,
        analyzedAt: new Date(),
        analysisError: null,
        // A project already released to the student stays approved; a fresh
        // report only reopens the queue when it has not been reviewed yet.
        status: assessment.status === "REVIEWED" ? "REVIEWED" : "ANALYSED",
      },
    });

    return complete;
  } catch (error) {
    const failure =
      error instanceof ProjectReviewError
        ? error
        : new ProjectReviewError(
            "The project could not be analysed. Check the repository URL and try again.",
            502,
          );

    if (!(error instanceof ProjectReviewError)) {
      console.error("Project analysis error:", error);
    }

    await prisma.projectAssessment
      .update({
        where: { id: assessment.id },
        data: {
          analysisError: failure.message,
          status: assessment.status === "REVIEWED" ? "REVIEWED" : "PENDING",
        },
      })
      .catch((updateError) => {
        console.error("Unable to record project analysis failure:", updateError);
      });

    throw failure;
  }
}
