"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CircleHelp } from "lucide-react";
import { buttonClass } from "@/src/components/uhms/primitives";
import { dashboardRouteForRole } from "@/src/lib/dashboard-routes";
import type { UserRole } from "@/src/generated/prisma/enums";

const introductions: Record<UserRole, { title: string; body: string }> = {
  SUPER_ADMIN: { title: "Your organisation overview", body: "Compare hubs and keep track of enrolment, attendance and teaching activity." },
  ADMIN: { title: "Your hub overview", body: "Start with today’s schedule, attendance and registrations that need review." },
  ACADEMIC_COORDINATOR: { title: "Your academic overview", body: "Compare planned and delivered lessons and find academic work ready for review." },
  INSTRUCTOR: { title: "Your teaching workspace", body: "See today’s sessions, work to mark and students who may need support." },
  STUDENT: { title: "Your learning workspace", body: "Pick up your current module and check today’s lessons, deadlines and feedback." },
};

const navigationSteps = [
  { target: "navigation", title: "Find your tools", body: "The menu lists the pages available for your role." },
  { target: "search", title: "Jump to a page", body: "Search by page name to get straight to the right part of your workspace." },
  { target: "notifications", title: "Check your updates", body: "Open the bell to read new notifications and follow their links." },
  { target: "profile", title: "Manage your account", body: "Use your account menu to change your password or sign out." },
];

export function DashboardTour({ role, userId, pathname }: { role: UserRole; userId: string; pathname: string }) {
  const storageKey = `dev-app:dashboard-tour:v1:${userId}:${role}`;
  const [selection, setSelection] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const hasSeenTour = useSyncExternalStore(
    (notify) => {
      window.addEventListener("storage", notify);
      return () => window.removeEventListener("storage", notify);
    },
    () => {
      try {
        return window.localStorage.getItem(storageKey) === "seen";
      } catch {
        return false;
      }
    },
    () => true,
  );
  const index = selection ?? (!dismissed && !hasSeenTour && pathname === dashboardRouteForRole(role) ? 0 : null);
  const steps = [{ target: "dashboard", ...introductions[role] }, ...navigationSteps];
  const step = index === null ? null : steps[index];
  const targetName = step?.target;

  useEffect(() => {
    if (!targetName) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    let target: Element | null;
    function highlight() {
      target?.classList.remove("dashboard-tour-target");
      const selector = targetName === "navigation"
        ? (desktop.matches ? "#dashboard-navigation" : '[data-tour="mobile-menu"]')
        : `[data-tour="${targetName}"]`;
      target = document.querySelector(selector);
      target?.classList.add("dashboard-tour-target");
    }
    highlight();
    desktop.addEventListener("change", highlight);
    return () => {
      desktop.removeEventListener("change", highlight);
      target?.classList.remove("dashboard-tour-target");
    };
  }, [targetName, pathname]);

  function dismiss() {
    try {
      window.localStorage.setItem(storageKey, "seen");
    } catch {
      // Closing still works for this session when browser storage is unavailable.
    }
    setDismissed(true);
    setSelection(null);
  }

  return (
    <>
      <button
        type="button"
        aria-label="Help and dashboard tour"
        aria-expanded={Boolean(step)}
        title="Help and dashboard tour"
        className="shrink-0 rounded-lg border border-hairline bg-white p-2 text-slate-600 hover:bg-canvas"
        onClick={() => setSelection(0)}
      >
        <CircleHelp size={19} aria-hidden="true" />
      </button>
      {step && index !== null ? (
        <section aria-label="Dashboard tour" className="glass-popover fixed inset-x-3 bottom-24 z-50 rounded-xl p-4 sm:left-auto sm:right-5 sm:w-96 lg:bottom-5">
          <div aria-live="polite">
            <p className="text-sm font-semibold text-uhms-blue">Getting started · {index + 1} of {steps.length}</p>
            <h2 className="mt-1 text-xl font-semibold">{step.title}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">{step.body}</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className={buttonClass({ variant: "ghost", size: "sm", className: "mr-auto" })} onClick={dismiss}>Skip tour</button>
            <button type="button" className={buttonClass({ variant: "secondary", size: "sm" })} disabled={index === 0} onClick={() => setSelection(index - 1)}>Back</button>
            <button type="button" className={buttonClass({ size: "sm" })} onClick={() => index === steps.length - 1 ? dismiss() : setSelection(index + 1)}>
              {index === steps.length - 1 ? "Finish" : "Next"}
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}
