import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, Check, Sparkles } from "lucide-react";
import { AmbientBackground } from "./ambient";
import { cn } from "./cn";

export const authPanelMaxWidth = "max-w-[27rem]";

export function UhmsMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[linear-gradient(140deg,#5b8dff,#1d4ed8_58%,#1636a0)] text-lg font-black tracking-tight text-white shadow-[0_16px_30px_-14px_rgba(29,78,216,0.9),inset_0_1px_0_rgba(255,255,255,0.5)]",
        className,
      )}
    >
      U
      <span className="absolute inset-x-2 top-1 h-px rounded-full bg-white/60" />
    </span>
  );
}

export type AuthStep = {
  title: string;
  description: string;
  icon: LucideIcon;
};

/**
 * Immersive split-screen shell shared by sign-in, registration and recovery.
 * A softly tinted glass welcome panel floats beside a brighter glass form
 * surface; both stack gracefully on small screens.
 */
export function AuthShell({
  eyebrow = "UNCOMMON HUB MANAGEMENT SYSTEM",
  title,
  description,
  steps,
  footnote,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  steps: AuthStep[];
  footnote?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-3 py-6 sm:px-5 sm:py-8 lg:px-8">
      <AmbientBackground />

      <div
        aria-hidden="true"
        className="float-gentle pointer-events-none absolute top-10 left-[6%] hidden h-24 w-24 rounded-full border border-white/50 bg-white/20 backdrop-blur-md xl:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[5%] bottom-14 hidden h-16 w-16 rounded-full border border-white/60 bg-white/30 backdrop-blur-md xl:block"
      />

      <div className="glass-panel glass-sheen enter relative mx-auto grid w-full max-w-6xl overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] md:grid-cols-2">
        <aside className="relative isolate flex flex-col justify-between overflow-hidden border-b border-white/60 px-6 py-8 sm:px-9 sm:py-10 md:border-r md:border-b-0 md:px-8 md:py-10 xl:px-12 xl:py-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(150deg,rgba(213,229,255,0.78)_0%,rgba(240,246,255,0.62)_44%,rgba(255,231,222,0.55)_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-20 -z-10 h-80 w-80 rounded-full bg-blue-400/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-4 -z-10 h-80 w-80 rounded-full bg-rose-300/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-40"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.65) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
              maskImage:
                "radial-gradient(ellipse 90% 70% at 10% 0%, black 0%, transparent 74%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 90% 70% at 10% 0%, black 0%, transparent 74%)",
            }}
          />

          <div className="relative">
            <Link
              href="/login"
              className="inline-flex items-center gap-3 rounded-2xl focus-visible:outline-none"
            >
              <UhmsMark />
              <span className="leading-tight">
                <span className="block text-sm font-bold tracking-[0.16em] text-slate-900 uppercase">
                  Uncommon Hub
                </span>
                <span className="block text-[11px] font-medium tracking-wide text-slate-500">
                  Management System
                </span>
              </span>
            </Link>

            <p className="glass-chip mt-8 flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[10px] font-semibold tracking-[0.16em] text-uhms-blue uppercase">
              <Sparkles size={12} aria-hidden="true" />
              {eyebrow}
            </p>
            <h1 className="title-gradient mt-4 max-w-md text-[1.9rem] leading-[1.08] font-semibold tracking-tight sm:text-[2.2rem] lg:text-[2.45rem] xl:text-[2.7rem]">
              {title}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-600 sm:text-[0.95rem]">
              {description}
            </p>

            <ol className="mt-8 hidden space-y-2.5 sm:block">
              {steps.map((step, index) => {
                const Icon = step.icon;

                return (
                  <li
                    key={step.title}
                    className="glass-tile group flex items-start gap-3 rounded-2xl px-3.5 py-3 transition-transform duration-200 hover:translate-x-1"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-uhms-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-white/70"
                    >
                      <Icon size={17} strokeWidth={2} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <span className="text-[10px] font-bold text-uhms-blue/80 tabular-nums">
                          0{index + 1}
                        </span>
                        {step.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                        {step.description}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <WelcomeIllustration />

          <div className="relative mt-8 hidden text-[11px] text-slate-500 lg:block">
            {footnote ?? (
              <span>
                Uncommon Hub · Academic operations, curriculum, cohorts and
                assessment in one system.
              </span>
            )}
          </div>
        </aside>

        <section className="relative flex items-center justify-center px-5 py-8 sm:px-8 sm:py-10 md:px-7 md:py-10 xl:px-10 xl:py-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent"
          />
          <div className={cn("enter-soft w-full", authPanelMaxWidth)}>{children}</div>
        </section>
      </div>
    </main>
  );
}

/**
 * Decorative schedule card. Purely visual (hidden from assistive tech) and
 * deliberately generic: it does not display institutional data.
 */
function WelcomeIllustration() {
  const rows = [
    { day: "Mon", topic: "Foundations", done: true },
    { day: "Tue", topic: "Guided practice", done: true },
    { day: "Wed", topic: "Applied project", done: false },
  ];

  return (
    <div
      aria-hidden="true"
      className="relative mt-9 hidden max-w-sm lg:block xl:mt-0"
    >
      <div className="glass-tile rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wide text-slate-800">
            Weekly teaching plan
          </span>
          <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-600/15 ring-inset">
            Draft
          </span>
        </div>
        <div className="mt-3 space-y-1.5">
          {rows.map((row) => (
            <div
              key={row.day}
              className="flex items-center gap-3 rounded-xl border border-white/60 bg-white/45 px-3 py-2 backdrop-blur-sm"
            >
              <span className="w-8 text-[10px] font-bold tracking-wide text-uhms-blue/70 uppercase">
                {row.day}
              </span>
              <span className="flex-1 text-xs text-slate-700">{row.topic}</span>
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full ring-1",
                  row.done
                    ? "bg-[linear-gradient(135deg,#60a5fa,#1d4ed8)] text-white ring-white/50"
                    : "bg-white/50 text-slate-400 ring-white/70",
                )}
              >
                <Check size={11} strokeWidth={3} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/60 pt-2.5 text-[10px] text-slate-500">
          <span>Instructor review</span>
          <span className="font-semibold text-slate-700">Shared with cohort</span>
        </div>
      </div>
      <div className="absolute -right-2 -bottom-4 flex items-center gap-1 rounded-xl border border-white/80 bg-white/85 px-3 py-2 text-[10px] font-semibold text-slate-700 shadow-lg backdrop-blur-md">
        One approved plan
        <ArrowUpRight size={11} className="text-uhms-blue" />
      </div>
    </div>
  );
}
