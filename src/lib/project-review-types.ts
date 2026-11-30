/**
 * Shared project-review vocabulary. Kept free of Prisma and server imports so
 * client components can describe a stored review without pulling in the server.
 */

export const requirementStatuses = [
  "MET",
  "PARTIAL",
  "MISSING",
  "UNVERIFIABLE",
] as const;

export type RequirementStatus = (typeof requirementStatuses)[number];

export type ProjectRequirement = {
  requirement: string;
  status: RequirementStatus;
  evidence: string;
  file: string | null;
};

export type ProjectReview = {
  summary: string;
  overview: string;
  requirements: ProjectRequirement[];
  /** Share of checkable requirements actually found, derived in code. */
  scopeMatch: number | null;
  strengths: string[];
  improvements: string[];
  missingArtifacts: string[];
  codeQuality: number;
  documentation: number;
  functionality: number;
  overallScore: number;
  feedback: string;
  filesReviewed: string[];
  fileCount: number;
  commitSha: string | null;
  model: string;
  generatedAt: string;
};
