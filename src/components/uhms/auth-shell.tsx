import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Check, Sparkles } from "lucide-react";
import { AmbientBackground } from "./ambient";
import { cn } from "./cn";
import { HubMark } from "./hub-mark";
import { DEFAULT_HUB, type HubBrand } from "@/src/lib/hubs";

export const authPanelMaxWidth = "max-w-[27rem]";

export function UhmsMark({
  hub = DEFAULT_HUB,
  className,
}: {
  hub?: HubBrand;
  className?: string;
}) {
  return <HubMark hub={hub} className={cn("h-11 w-11", className)} />;
}

export type AuthStep = {
  title: string;
  description: string;
  icon: LucideIcon;
};

/**
 * Split-screen shell shared by sign-in, registration and recovery.
 * Blue-to-cyan welcome panel on the left, clean white form on the right;
 * the panels stack on small screens.
 */
export function AuthShell({
  eyebrow,
  title,
  description,
  steps,
  footnote,
  hub = DEFAULT_HUB,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  steps: AuthStep[];
  footnote?: ReactNode;
  hub?: HubBrand;
  children: ReactNode;
}) {
  return (
    <main
      className="relative min-h-screen lg:grid lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:p-6"
      style={hub.fontFamily ? { fontFamily: hub.fontFamily } : undefined}
    >
      <AmbientBackground />
      <aside
        className="enter glass-sheen relative isolate overflow-hidden rounded-b-[2rem] px-6 py-8 text-white shadow-[0_30px_70px_-40px_rgba(11,42,111,0.9)] backdrop-blur-xl sm:px-10 sm:py-10 lg:flex lg:flex-col lg:justify-between lg:rounded-[2rem] lg:px-14 lg:py-12"
        style={{
          backgroundImage: `linear-gradient(135deg, ${hub.accent.from} 0%, ${hub.accent.mid} 52%, ${hub.accent.to} 100%)`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.18]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.6) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage:
              "radial-gradient(ellipse at 20% 0%, black 0%, transparent 72%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at 20% 0%, black 0%, transparent 72%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 -z-10 h-80 w-80 rounded-full bg-cyan-200/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 -z-10 h-96 w-96 rounded-full bg-blue-500/50 blur-3xl"
        />

        <div className="relative">
          <Link
            href="/login"
            className="inline-flex items-center gap-3 rounded-2xl focus-visible:outline-none"
          >
            <UhmsMark hub={hub} />
            <span className="leading-tight">
              <span className="block text-sm font-bold tracking-[0.18em] uppercase">
                {hub.name}
              </span>
              <span className="block text-[11px] font-medium tracking-wide text-blue-100">
                {hub.subtitle}
              </span>
            </span>
          </Link>

          <p className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold tracking-[0.16em] text-cyan-50 uppercase ring-1 ring-white/20">
            <Sparkles size={12} aria-hidden="true" />
            {eyebrow ?? hub.systemName.toUpperCase()}
          </p>
          <h1 className="mt-4 max-w-md text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-blue-50/90 sm:text-[0.95rem]">
            {description}
          </p>

          <ol className="mt-8 space-y-4">
            {steps.map((step, index) => {
              const Icon = step.icon;

              return (
                <li key={step.title} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur"
                  >
                    <Icon size={17} strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className="text-[11px] font-bold text-cyan-200 tabular-nums">
                        0{index + 1}
                      </span>
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-5 text-blue-50/80">
                      {step.description}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <WelcomeIllustration />

        <div className="relative mt-8 hidden text-[11px] text-blue-100/80 lg:block">
          {footnote ?? (
            <span>
              {hub.name} · {hub.tagline}
            </span>
          )}
        </div>
      </aside>

      <section className="flex min-h-[60vh] items-center justify-center px-5 py-10 sm:px-8 lg:min-h-0 lg:px-6 lg:py-10">
        <div
          className={cn(
            "enter glass-strong glass-sheen w-full rounded-[2rem] p-6 sm:p-8",
            authPanelMaxWidth,
          )}
        >
          {children}
        </div>
      </section>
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
    <div aria-hidden="true" className="relative mt-10 hidden sm:block lg:mt-0">
      <div className="max-w-sm rounded-2xl bg-white/12 p-4 ring-1 ring-white/25 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wide text-white">
            Weekly teaching plan
          </span>
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-50">
            Draft
          </span>
        </div>
        <div className="mt-3 space-y-2">
          {rows.map((row) => (
            <div
              key={row.day}
              className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2"
            >
              <span className="w-8 text-[10px] font-bold tracking-wide text-cyan-100 uppercase">
                {row.day}
              </span>
              <span className="flex-1 text-xs text-white">{row.topic}</span>
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full ring-1",
                  row.done
                    ? "bg-cyan-300/90 text-uhms-navy ring-cyan-200/60"
                    : "bg-white/10 text-white/50 ring-white/25",
                )}
              >
                <Check size={11} strokeWidth={3} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2 text-[10px] text-blue-50/80">
          <span>Instructor review</span>
          <span className="font-semibold text-white">Shared with cohort</span>
        </div>
      </div>
      <div className="absolute -right-2 -bottom-4 rounded-xl bg-white px-3 py-2 text-[10px] font-semibold text-uhms-navy shadow-lg ring-1 ring-white/40">
        One approved plan · every dashboard
      </div>
    </div>
  );
}
