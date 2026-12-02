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
    <header className="enter mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="glass-chip inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-uhms-blue uppercase">
          <span
            aria-hidden="true"
            className="pulse-ring h-1.5 w-1.5 rounded-full bg-uhms-blue shadow-[0_0_10px_rgba(29,78,216,0.7)]"
          />
          {eyebrow}
        </p>
        <h1 className="title-gradient mt-3 text-[1.55rem] leading-tight font-semibold tracking-tight sm:text-[1.9rem]">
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
        <h2 className="text-base font-semibold text-slate-900 sm:text-lg">{title}</h2>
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
    <section className={cn("glass-panel glass-sheen rounded-3xl", className)}>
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
      className={cn("glass-panel glass-sheen overflow-hidden rounded-3xl", className)}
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
        <div className="border-t border-white/55 bg-white/20 px-5 py-3 sm:px-6">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/* Explicit glass-named aliases keep the design vocabulary obvious in pages. */
export const GlassPanel = Panel;
export const GlassCard = Card;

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

const metricGlow = {
  blue: "from-blue-400/24",
  emerald: "from-emerald-400/22",
  amber: "from-amber-400/24",
  rose: "from-rose-400/22",
  slate: "from-slate-400/16",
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
    <article className="glass-panel glass-sheen lift group relative overflow-hidden rounded-3xl p-5">
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-12 -right-10 h-32 w-32 rounded-full bg-gradient-to-br to-transparent opacity-70 blur-2xl transition-opacity duration-300 group-hover:opacity-100",
          metricGlow[tone],
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-600">{label}</h2>
        {Icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset backdrop-blur-sm transition-transform duration-300 group-hover:scale-[1.06]",
              metricTones[tone],
            )}
          >
            <Icon size={18} strokeWidth={2} />
          </span>
        ) : null}
      </div>
      <p className="relative mt-3 text-[1.9rem] leading-none font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {detail ? (
        <p className="relative mt-2.5 text-sm text-slate-600">{detail}</p>
      ) : null}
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
    <div className="glass-tile flex flex-col items-center rounded-2xl border-dashed px-6 py-10 text-center">
      {Icon ? (
        <span
          aria-hidden="true"
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/75 bg-white/65 text-uhms-blue shadow-[0_14px_30px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md"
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
        className="h-5 w-5 animate-spin rounded-full border-2 border-white/80 border-t-uhms-blue shadow-[0_0_12px_rgba(29,78,216,0.2)]"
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
  COMPLETED: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  ACTIVE: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  APPROVED: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  PUBLISHED: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  GRADED: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  REVIEWED: "bg-emerald-500/14 text-emerald-800 ring-emerald-600/25",
  SUBMITTED: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  OVERDUE: "bg-rose-500/14 text-rose-800 ring-rose-600/25",
  DRAFT_READY: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  REVIEW_READY: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  EXTRACTING: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  SUPERSEDED: "bg-slate-500/12 text-slate-700 ring-slate-500/20",
  WEEKLY_TEST: "bg-amber-500/16 text-amber-800 ring-amber-600/25",
  IN_PROGRESS: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  ANALYSED: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  ANALYZING: "bg-blue-500/14 text-blue-800 ring-blue-600/25",
  UPLOADED: "bg-slate-500/12 text-slate-700 ring-slate-500/20",
  DRAFT: "bg-amber-500/16 text-amber-800 ring-amber-600/25",
  PENDING: "bg-amber-500/16 text-amber-800 ring-amber-600/25",
  PLANNED: "bg-amber-500/16 text-amber-800 ring-amber-600/25",
  WITHDRAWN: "bg-slate-500/12 text-slate-700 ring-slate-500/20",
  CANCELLED: "bg-rose-500/14 text-rose-800 ring-rose-600/25",
  INACTIVE: "bg-rose-500/14 text-rose-800 ring-rose-600/25",
  ANALYSIS_FAILED: "bg-rose-500/14 text-rose-800 ring-rose-600/25",
  FAILED: "bg-rose-500/14 text-rose-800 ring-rose-600/25",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTones[status] ?? "bg-slate-500/12 text-slate-700 ring-slate-400/25";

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
    "sheen-hover border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_0_rgba(8,30,90,0.2)] hover:brightness-[1.06] hover:shadow-[0_22px_42px_-18px_rgba(29,78,216,0.98)]",
  secondary:
    "sheen-hover border border-white/80 bg-white/55 text-slate-700 shadow-[0_12px_26px_-22px_rgba(15,23,42,0.6),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl hover:border-white hover:bg-white/78 hover:text-slate-900",
  ghost:
    "border border-transparent text-slate-600 hover:border-white/65 hover:bg-white/55 hover:text-slate-900",
  danger:
    "sheen-hover border border-rose-300/50 bg-[linear-gradient(135deg,#fb7185,#e11d48_60%,#9f1239)] text-white shadow-[0_18px_34px_-18px_rgba(190,18,60,0.95),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105",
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

export const GlassButton = Button;

/* -------------------------------------------------------------------------- */
/*  Form controls                                                              */
/* -------------------------------------------------------------------------- */

export const inputClass =
  "glass-field px-3.5 py-2.5 text-sm disabled:cursor-not-allowed disabled:bg-white/40 disabled:text-slate-500";

export const selectClass = `${inputClass} appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2364748b%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:16px_16px] bg-[right_0.85rem_center] bg-no-repeat pr-10`;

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
  const denseClass = dense ? "[&_td]:py-2.5 [&_th]:py-2.5" : undefined;

  if (rows.length === 0 && empty) {
    return <div className={className}>{empty}</div>;
  }

  return (
    <div className={cn("uhms-scroll -mx-5 overflow-x-auto sm:-mx-6", className)}>
      <table className={cn("uhms-table min-w-[36rem]", denseClass)}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  alignment[column.align ?? "left"],
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(alignment[column.align ?? "left"], column.className)}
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
    blue: "bg-[linear-gradient(90deg,#60a5fa,#1d4ed8)] shadow-[0_0_14px_rgba(29,78,216,0.35)]",
    emerald:
      "bg-[linear-gradient(90deg,#6ee7b7,#059669)] shadow-[0_0_14px_rgba(5,150,105,0.28)]",
    amber:
      "bg-[linear-gradient(90deg,#fcd34d,#d97706)] shadow-[0_0_14px_rgba(217,119,6,0.28)]",
    rose: "bg-[linear-gradient(90deg,#fda4af,#e11d48)] shadow-[0_0_14px_rgba(225,29,72,0.26)]",
  };

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={ceiling}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-white/45 ring-1 ring-white/65 ring-inset"
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
          tones[tone],
        )}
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
            <span className="font-semibold text-slate-900 tabular-nums">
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
        <span className="font-semibold text-slate-900 tabular-nums">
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
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g stroke="rgba(148,163,184,0.16)" strokeWidth="0.4">
          <line x1="0" y1="10" x2="100" y2="10" />
          <line x1="0" y1="22" x2="100" y2="22" />
          <line x1="0" y1="34" x2="100" y2="34" />
        </g>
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
          style={{ filter: "drop-shadow(0 2px 4px rgba(29,78,216,0.35))" }}
        />
        {coordinates.map(({ x, y }, index) => (
          <circle
            key={index}
            cx={x}
            cy={y}
            r={index === coordinates.length - 1 ? 1.4 : 0.8}
            fill="#ffffff"
            stroke="currentColor"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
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
