import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";
import { DEFAULT_HUB, UNCOMMON_WORDMARK, type HubBrand } from "@/src/lib/hubs";

export const authPanelMaxWidth = "max-w-[27rem]";

export type AuthStep = {
  title: string;
  description: string;
  icon: LucideIcon;
};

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
      className="relative flex min-h-screen items-center justify-center px-3 py-6 sm:px-5 sm:py-8 lg:px-8"
      style={hub.fontFamily ? { fontFamily: hub.fontFamily } : undefined}
    >
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-2xl border border-hairline bg-white md:grid-cols-2">
        <aside className="flex flex-col justify-between border-b border-hairline bg-uhms-blue-soft px-6 py-8 sm:px-9 md:border-r md:border-b-0 md:px-8 md:py-12 xl:px-12">
          <div className="relative">
            <Link
              href="/login"
              className="inline-flex flex-col items-start gap-3 rounded-lg"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={UNCOMMON_WORDMARK}
                alt="Uncommon"
                width={1412}
                height={136}
                className="h-auto w-40"
              />
              <span className="leading-tight">
                <span className="block text-sm font-semibold text-uhms-navy">
                  {hub.name}
                </span>
                <span className="block text-[11px] font-medium tracking-wide text-slate-500">
                  {hub.subtitle}
                </span>
              </span>
            </Link>

            <p className="mt-7 text-sm font-semibold text-uhms-blue">
              {eyebrow ?? hub.systemName}
            </p>
            <h1 className="mt-2 max-w-md text-3xl leading-tight font-semibold tracking-tight text-uhms-navy lg:text-4xl">
              {title}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-600 sm:text-[0.95rem]">
              {description}
            </p>

            <ol className="mt-8 hidden space-y-4 md:block">
              {steps.map((step) => {
                const Icon = step.icon;

                return (
                  <li
                    key={step.title}
                    className="flex items-start gap-3"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-uhms-blue"
                    >
                      <Icon size={17} strokeWidth={2} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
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

          <div className="relative mt-8 hidden text-[11px] text-slate-500 lg:block">
            {footnote ?? (
              <span>
                {hub.name} · {hub.tagline}
              </span>
            )}
          </div>
        </aside>

        <section className="relative flex items-center justify-center px-5 py-8 sm:px-8 sm:py-10 md:px-7 md:py-10 xl:px-10 xl:py-12">
          <div className={cn("w-full", authPanelMaxWidth)}>{children}</div>
        </section>
      </div>
    </main>
  );
}
