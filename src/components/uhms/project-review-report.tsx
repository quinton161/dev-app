import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  FileCode2,
  MinusCircle,
  XCircle,
} from "lucide-react";
import type {
  ProjectReview,
  RequirementStatus,
} from "@/src/lib/project-review-types";
import { cn } from "./cn";

const statusStyles: Record<
  RequirementStatus,
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  MET: {
    label: "Built",
    className: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
    icon: CheckCircle2,
  },
  PARTIAL: {
    label: "Partial",
    className: "bg-amber-50 text-amber-800 ring-amber-600/20",
    icon: MinusCircle,
  },
  MISSING: {
    label: "Missing",
    className: "bg-rose-50 text-rose-800 ring-rose-600/20",
    icon: XCircle,
  },
  UNVERIFIABLE: {
    label: "Not checkable",
    className: "bg-slate-100 text-slate-700 ring-slate-500/20",
    icon: CircleHelp,
  },
};

function ScorePill({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className="mt-0.5 text-lg font-bold text-slate-950 tabular-nums">
        {value === null ? "—" : `${value}%`}
      </p>
    </div>
  );
}

export function ProjectScopeBlock({ scope }: { scope: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        Project scope submitted by the student
      </p>
      <p className="mt-1.5 text-sm leading-6 whitespace-pre-wrap text-slate-700">
        {scope}
      </p>
    </div>
  );
}

export default function ProjectReviewReport({
  review,
  className,
}: {
  review: ProjectReview;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <ScorePill label="Scope match" value={review.scopeMatch} />
        <ScorePill label="AI overall" value={review.overallScore} />
        <ScorePill label="Code" value={review.codeQuality} />
        <ScorePill label="Docs" value={review.documentation} />
        <ScorePill label="Functionality" value={review.functionality} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-sm leading-6 text-slate-800">{review.summary}</p>
        {review.overview ? (
          <p className="mt-2 text-sm leading-6 text-slate-600">{review.overview}</p>
        ) : null}
        <p className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <FileCode2 size={12} aria-hidden="true" />
            {review.filesReviewed.length} of {review.fileCount} files read
          </span>
          {review.commitSha ? (
            <span className="font-mono">{review.commitSha.slice(0, 10)}</span>
          ) : null}
          <span>{review.model}</span>
        </p>
      </div>

      {review.requirements.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <p className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
            Scope checked against the code ({review.requirements.length})
          </p>
          <ul className="divide-y divide-slate-100 bg-white">
            {review.requirements.map((item, index) => {
              const style = statusStyles[item.status];
              const Icon = style.icon;
              return (
                <li key={`${item.requirement}-${index}`} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {item.requirement}
                    </p>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                        style.className,
                      )}
                    >
                      <Icon size={11} aria-hidden="true" />
                      {style.label}
                    </span>
                  </div>
                  {item.evidence ? (
                    <p className="mt-1.5 text-sm leading-6 text-slate-600">
                      {item.evidence}
                    </p>
                  ) : null}
                  {item.file ? (
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {item.file}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {review.missingArtifacts.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-950">
            <AlertTriangle size={14} aria-hidden="true" />
            What the scope implies but the code does not show
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-900">
            {review.missingArtifacts.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {review.strengths.length > 0 ? (
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Strengths
            </p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-700">
              {review.strengths.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {review.improvements.length > 0 ? (
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Areas to improve
            </p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-700">
              {review.improvements.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {review.feedback ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Reviewer notes
          </p>
          <p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-slate-700">
            {review.feedback}
          </p>
        </div>
      ) : null}
    </div>
  );
}
