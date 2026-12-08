"use client";

import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Code2,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  Home,
  Layers,
  ListChecks,
  NotebookPen,
  TrendingUp,
  Users,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { dashboardRouteForRole } from "@/src/lib/dashboard-routes";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

export const ADMIN_NAV: NavSection[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: dashboardRouteForRole(UserRole.ADMIN),
        icon: Home,
      },
    ],
  },
  {
    title: "Academic management",
    items: [
      { label: "Students", href: "/dashboard/students", icon: GraduationCap },
      { label: "Staff", href: "/dashboard/staff", icon: Briefcase },
      { label: "Cohorts", href: "/dashboard/cohorts", icon: Layers },
      { label: "Curriculum", href: "/dashboard/curriculum", icon: BookOpen },
      {
        label: "Curriculum planner",
        href: "/dashboard/teaching-plans",
        icon: CalendarDays,
      },
      {
        label: "Learning calendar",
        href: "/dashboard/calendar",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Assessment",
    items: [
      {
        label: "Assignments & tests",
        href: "/dashboard/admin/assessments",
        icon: ListChecks,
      },
      {
        label: "Results & grades",
        href: "/dashboard/admin/grades",
        icon: ClipboardCheck,
      },
    ],
  },
  {
    title: "Tracking",
    items: [
      {
        label: "Academic overview",
        href: "/dashboard/admin/tracking",
        icon: TrendingUp,
      },
      {
        label: "Notifications",
        href: "/dashboard/notifications",
        icon: Bell,
      },
    ],
  },
  {
    title: "Reporting",
    items: [
      {
        label: "Academic analytics",
        href: "/dashboard/admin/analytics",
        icon: BarChart3,
      },
    ],
  },
];

export const COORDINATOR_NAV: NavSection[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: dashboardRouteForRole(UserRole.ACADEMIC_COORDINATOR),
        icon: Home,
      },
    ],
  },
  {
    title: "Academic management",
    items: [
      { label: "Students", href: "/dashboard/students", icon: Users },
      { label: "Staff", href: "/dashboard/staff", icon: Briefcase },
      { label: "Cohorts", href: "/dashboard/cohorts", icon: Layers },
      { label: "Curriculum", href: "/dashboard/curriculum", icon: BookOpen },
      {
        label: "Teaching plans",
        href: "/dashboard/teaching-plans",
        icon: CalendarDays,
      },
      {
        label: "Learning calendar",
        href: "/dashboard/calendar",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Tracking",
    items: [
      {
        label: "Academic overview",
        href: "/dashboard/admin/tracking",
        icon: TrendingUp,
      },
      {
        label: "Notifications",
        href: "/dashboard/notifications",
        icon: Bell,
      },
    ],
  },
];

export const INSTRUCTOR_NAV: NavSection[] = [
  {
    title: "My teaching",
    items: [
      {
        label: "Dashboard",
        href: dashboardRouteForRole(UserRole.INSTRUCTOR),
        icon: Home,
      },
      { label: "My cohorts", href: "/dashboard/cohorts", icon: Layers },
      {
        label: "Upload lesson plan",
        href: "/dashboard/instructor/lesson-plans",
        icon: FileUp,
      },
      {
        label: "Daily lesson plans",
        href: "/dashboard/instructor/lessons",
        icon: NotebookPen,
      },
      {
        label: "Weekly teaching plans",
        href: "/dashboard/teaching-plans",
        icon: CalendarDays,
      },
      {
        label: "Teaching calendar",
        href: "/dashboard/calendar",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Student management",
    items: [
      { label: "My students", href: "/dashboard/students", icon: GraduationCap },
      {
        label: "Student monitoring",
        href: "/dashboard/instructor/students",
        icon: ChartColumn,
      },
      {
        label: "Notifications",
        href: "/dashboard/notifications",
        icon: Bell,
      },
    ],
  },
  {
    title: "Assessment",
    items: [
      {
        label: "Assignments & tests",
        href: "/dashboard/instructor/assignments",
        icon: ListChecks,
      },
      {
        label: "Marking & feedback",
        href: "/dashboard/instructor/marking",
        icon: ClipboardCheck,
      },
    ],
  },
  {
    title: "Reporting",
    items: [
      {
        label: "Teaching reports",
        href: "/dashboard/instructor/reports",
        icon: FileSpreadsheet,
      },
    ],
  },
];

export const STUDENT_NAV: NavSection[] = [
  {
    title: "My learning",
    items: [
      {
        label: "Dashboard",
        href: dashboardRouteForRole(UserRole.STUDENT),
        icon: Home,
      },
      { label: "My curriculum", href: "/dashboard/curriculum", icon: BookOpen },
      {
        label: "Learning calendar",
        href: "/dashboard/calendar",
        icon: CalendarDays,
      },
      { label: "My cohorts", href: "/dashboard/cohorts", icon: Layers },
    ],
  },
  {
    title: "My work",
    items: [
      {
        label: "Assignments & tests",
        href: "/dashboard/student/assignments",
        icon: ListChecks,
      },
      {
        label: "My projects",
        href: "/dashboard/student/projects",
        icon: Code2,
      },
    ],
  },
  {
    title: "Assessments",
    items: [
      {
        label: "Results & feedback",
        href: "/dashboard/student/results",
        icon: ClipboardCheck,
      },
    ],
  },
  {
    title: "My progress",
    items: [
      {
        label: "Progress & achievements",
        href: "/dashboard/student/progress",
        icon: ChartColumn,
      },
      {
        label: "Notifications",
        href: "/dashboard/notifications",
        icon: Bell,
      },
    ],
  },
];

const SUPER_ADMIN_NAV: NavSection[] = [
  { title: "Overview", items: [{ label: "Dashboard", href: dashboardRouteForRole(UserRole.SUPER_ADMIN), icon: Home }] },
  ...ADMIN_NAV.slice(1),
];

export function navForRole(role: UserRole): NavSection[] {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return SUPER_ADMIN_NAV;
    case UserRole.ADMIN:
      return ADMIN_NAV;
    case UserRole.ACADEMIC_COORDINATOR:
      return COORDINATOR_NAV;
    case UserRole.INSTRUCTOR:
      return INSTRUCTOR_NAV;
    case UserRole.STUDENT:
      return STUDENT_NAV;
  }
}

export function flattenNav(sections: NavSection[]): NavItem[] {
  return sections.flatMap((section) => section.items);
}

export function isNavActive(pathname: string, href: string) {
  const [path] = href.split("#");

  if (pathname === path) {
    return true;
  }

  const homeRoutes = [
    "/dashboard/super-admin",
    "/dashboard/coordinator",
    "/dashboard/admin",
    "/dashboard/instructor",
    "/dashboard/student",
  ];

  if (homeRoutes.includes(path)) {
    return false;
  }

  return pathname.startsWith(`${path}/`);
}
