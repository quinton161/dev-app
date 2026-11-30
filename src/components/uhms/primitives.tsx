import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

/* -------------------------------------------------------------------------- */
/*  Layout                                                                     */
/* -------------------------------------------------------------------------- */

export function PageFrame({
  children,
  maxWidth = "7xl",
}: {
  children: ReactNode;
  maxWidth?: "4xl" | "5xl" | "6xl" | "7xl";
}) {
  const widths = {
    "4xl": "max-w-4xl",
    "5xl": "max-w-5xl",
    "6xl": "max-w-6xl",
    "7xl": "max-w-7xl",
  };

  return <div className={cn("mx-auto w-full", widths[maxWidth])}>{children}</div>;
}

export function PageHeader({
  eyebrow = "UHMS",
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/45 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-uhms-blue uppercase shadow-[0_10px_24px_-20px_rgba(15,23,42,0.7)] backdrop-blur-md">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uhms-blue shadow-[0_0_8px_rgba(29,78,216,0.65)]" />
          {eyebrow}
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[1.75rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-[0.95rem]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export function SectionHeading({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Surfaces                                                                   */
/* -------------------------------------------------------------------------- */

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "glass-panel glass-sheen rounded-3xl",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  footer,
  id,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
  id?: string;
}) {
  const headingId = title
    ? `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-heading`
    : undefined;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        "glass-panel glass-sheen rounded-3xl",
        className,
      )}
    >
      {title || actions || description ? (
        <div className="flex flex-col gap-3 border-b border-white/55 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            {title ? (
              <h2
                id={headingId}
                className="text-base font-semibold tracking-tight text-slate-900"
              >
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className="px-5 py-5 sm:px-6">{children}</div>
      {footer ? (
        <div className="border-t border-white/55 px-5 py-3 sm:px-6">{footer}</div>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Metrics                                                                    */
/* -------------------------------------------------------------------------- */

const metricTones = {
  blue: "bg-blue-500/12 text-uhms-blue ring-blue-500/20",
  emerald: "bg-emerald-500/12 text-emerald-700 ring-emerald-500/20",
  amber: "bg-amber-500/14 text-amber-700 ring-amber-500/20",
  rose: "bg-rose-500/12 text-rose-700 ring-rose-500/20",
  slate: "bg-slate-500/10 text-slate-700 ring-slate-500/15",
} as const;

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "blue",
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  icon?: LucideIcon;
  tone?: keyof typeof metricTones;
}) {
  return (
    <article className="glass-panel glass-sheen lift rounded-3xl p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-700">{label}</h2>
        {Icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset backdrop-blur-sm",
              metricTones[tone],
            )}
          >
            <Icon size={18} strokeWidth={2} />
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {detail ? <p className="mt-2 text-sm text-slate-600">{detail}</p> : null}
    </article>
  );
}

export function StatGrid({
  children,
  columns = 4,
}: {
  children: ReactNode;
  columns?: 2 | 3 | 4;
}) {
  const grid = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 xl:grid-cols-4",
  };

  return (
    <div className={cn("stagger-grid grid gap-4", grid[columns])}>{children}</div>
  );
}

/* -------------------------------------------------------------------------- */
/*  States                                                                     */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  title,
  description,
  action,
  icon: Icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="glass-subtle flex flex-col items-center rounded-2xl border-dashed px-6 py-10 text-center">
      {Icon ? (
        <span
          aria-hidden="true"
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/70 bg-white/60 text-uhms-blue shadow-[0_12px_26px_-18px_rgba(15,23,42,0.6)] backdrop-blur-md"
        >
          <Icon size={20} />
        </span>
      ) : null}
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16" role="status">
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-white/70 border-t-uhms-blue"
      />
      <span className="text-sm text-slate-600">{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("skeleton rounded-2xl", className)}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Badges                                                                     */
/* -------------------------------------------------------------------------- */

const statusTones: Record<string, string> = {
  COMPLETED: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  ACTIVE: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  APPROVED: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  PUBLISHED: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  GRADED: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  REVIEWED: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  SUBMITTED: "bg-blue-50 text-blue-800 ring-blue-600/20",
  OVERDUE: "bg-rose-50 text-rose-800 ring-rose-600/20",
  DRAFT_READY: "bg-blue-50 text-blue-800 ring-blue-600/20",
  REVIEW_READY: "bg-blue-50 text-blue-800 ring-blue-600/20",
  EXTRACTING: "bg-blue-50 text-blue-800 ring-blue-600/20",
  SUPERSEDED: "bg-slate-100 text-slate-700 ring-slate-500/20",
  WEEKLY_TEST: "bg-amber-50 text-amber-800 ring-amber-600/20",
  IN_PROGRESS: "bg-blue-50 text-blue-800 ring-blue-600/20",
  ANALYSED: "bg-blue-50 text-blue-800 ring-blue-600/20",
  ANALYZING: "bg-blue-50 text-blue-800 ring-blue-600/20",
  UPLOADED: "bg-slate-100 text-slate-700 ring-slate-500/20",
  DRAFT: "bg-amber-50 text-amber-800 ring-amber-600/20",
  PENDING: "bg-amber-50 text-amber-800 ring-amber-600/20",
  PLANNED: "bg-amber-50 text-amber-800 ring-amber-600/20",
  WITHDRAWN: "bg-slate-100 text-slate-700 ring-slate-500/20",
  CANCELLED: "bg-rose-50 text-rose-800 ring-rose-600/20",
  INACTIVE: "bg-rose-50 text-rose-800 ring-rose-600/20",
  ANALYSIS_FAILED: "bg-rose-50 text-rose-800 ring-rose-600/20",
  FAILED: "bg-rose-50 text-rose-800 ring-rose-600/20",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTones[status] ?? "bg-slate-100 text-slate-700 ring-slate-500/20";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset backdrop-blur-md",
        tone,
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {formatLabel(status)}
    </span>
  );
}

export function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/* -------------------------------------------------------------------------- */
/*  Actions                                                                    */
/* -------------------------------------------------------------------------- */

const buttonVariants = {
  primary:
    "border border-blue-400/40 bg-[linear-gradient(135deg,#2f6bff_0%,#1d4ed8_58%,#1739a8_100%)] text-white shadow-[0_14px_28px_-16px_rgba(29,78,216,0.9),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-[1.07] hover:shadow-[0_18px_36px_-16px_rgba(29,78,216,0.95)]",
  secondary:
    "border border-white/75 bg-white/55 text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md hover:border-white hover:bg-white/75 hover:text-slate-900",
  ghost:
    "border border-transparent text-slate-600 hover:border-white/60 hover:bg-white/50 hover:text-slate-900",
  danger:
    "border border-rose-400/40 bg-[linear-gradient(135deg,#f43f5e,#be123c)] text-white shadow-[0_14px_28px_-16px_rgba(190,18,60,0.9),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110",
} as const;

const buttonSizes = {
  sm: "min-h-8 px-3 py-1.5 text-xs gap-1.5",
  md: "min-h-10 px-4 py-2 text-sm gap-2",
} as const;

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
  className?: string;
} = {}) {
  return cn(
    "press inline-flex items-center justify-center rounded-2xl font-semibold disabled:cursor-not-allowed disabled:opacity-60",
    buttonVariants[variant],
    buttonSizes[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentPropsWithoutRef<"button"> & {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
}) {
  return <button className={buttonClass({ variant, size, className })} {...props} />;
}

/* -------------------------------------------------------------------------- */
/*  Form controls                                                              */
/* -------------------------------------------------------------------------- */

export const inputClass =
  "w-full rounded-2xl border border-white/75 bg-white/60 px-3.5 py-2.5 text-sm text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md outline-none transition placeholder:text-slate-400 focus:border-uhms-blue/60 focus:bg-white/85 focus:ring-4 focus:ring-blue-500/15 disabled:bg-white/40 disabled:text-slate-500";

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-700">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Tables                                                                     */
/* -------------------------------------------------------------------------- */

export type TableColumn<Row> = {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
};

export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  caption,
  empty,
  dense = false,
  className,
}: {
  columns: TableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => string;
  caption?: string;
  empty?: ReactNode;
  dense?: boolean;
  className?: string;
}) {
  const alignment = {
    left: "text-left",
    right: "text-right",
    center: "text-center",
  };
  const cellPadding = dense ? "px-4 py-2.5" : "px-5 py-3.5 sm:px-6";

  if (rows.length === 0 && empty) {
    return <div className={className}>{empty}</div>;
  }

  return (
    <div className={cn("uhms-scroll -mx-5 overflow-x-auto sm:-mx-6", className)}>
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-white/60 bg-white/45 backdrop-blur-sm">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap text-slate-500 uppercase",
                  cellPadding,
                  alignment[column.align ?? "left"],
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/55">
          {rows.map((row) => (
            <tr
              key={getRowKey(row)}
              className="text-slate-700 transition-colors duration-200 hover:bg-white/55"
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    cellPadding,
                    "align-middle",
                    alignment[column.align ?? "left"],
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Data visualisation (dependency-free, server-safe)                          */
/* -------------------------------------------------------------------------- */

export function ProgressBar({
  value,
  max,
  tone = "blue",
  label,
}: {
  value: number;
  max?: number;
  tone?: "blue" | "emerald" | "amber" | "rose";
  label?: string;
}) {
  const ceiling = Math.max(1, max ?? 100);
  const percentage = Math.min(100, Math.round((value / ceiling) * 100));
  const tones = {
    blue: "bg-uhms-blue",
    emerald: "bg-emerald-500",
    amber: "bg-amber-500",
    rose: "bg-rose-500",
  };

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={ceiling}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-white/50 ring-1 ring-white/60 ring-inset"
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", tones[tone])}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}

export function BarChart({
  data,
  label,
  valueSuffix = "",
}: {
  data: Array<{ label: string; value: number; tone?: "blue" | "emerald" | "amber" | "rose" }>;
  label: string;
  valueSuffix?: string;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));

  return (
    <ul aria-label={label} className="space-y-4">
      {data.map((item) => (
        <li key={item.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-slate-600">{formatLabel(item.label)}</span>
            <span className="font-semibold text-slate-950 tabular-nums">
              {item.value}
              {valueSuffix}
            </span>
          </div>
          <ProgressBar
            value={item.value}
            max={max}
            tone={item.tone ?? "blue"}
            label={`${formatLabel(item.label)}: ${item.value}`}
          />
        </li>
      ))}
    </ul>
  );
}

export function TrendChart({
  points,
  label,
  height = 140,
}: {
  points: Array<{ label: string; value: number }>;
  label: string;
  height?: number;
}) {
  if (points.length === 0) {
    return null;
  }

  const max = Math.max(...points.map((point) => point.value), 1);
  const min = Math.min(...points.map((point) => point.value), 0);
  const span = Math.max(1, max - min);
  const step = points.length > 1 ? 100 / (points.length - 1) : 100;

  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? 50 : index * step,
    y: 40 - ((point.value - min) / span) * 34 - 3,
  }));

  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
  const area = `0,40 ${line} 100,40`;
  const last = points[points.length - 1]!;

  return (
    <figure className="w-full">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold text-slate-950 tabular-nums">
          {last.value}
        </span>
      </figcaption>
      <svg
        role="img"
        aria-label={`${label}. Latest ${last.value}. Highest ${max}.`}
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="w-full text-uhms-blue"
        style={{ height }}
      >
        <defs>
          <linearGradient id="uhms-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polyline
          points={area}
          fill="url(#uhms-trend-fill)"
          stroke="none"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={line}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <ul className="mt-2 flex justify-between text-[11px] text-slate-500">
        {points.map((point, index) => (
          <li key={`${point.label}-${index}`} className="truncate">
            {point.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}
