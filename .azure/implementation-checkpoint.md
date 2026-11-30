# Implementation checkpoint

**Approved plan:** `.azure/project-plan.md` (`Status: Approved`)
**Checkpoint:** Administrator dashboard redesign complete
**Status:** Admin phase validated and preserved in the working tree; no integration hand-off or Instructor/Student dashboard redesign started.

## Baseline observations

- Existing Next.js App Router dashboard routes include `/dashboard`, `/dashboard/admin`, `/dashboard/calendar`, `/dashboard/cohorts` (including cohort detail), `/dashboard/curriculum`, `/dashboard/reports`, `/dashboard/staff`, `/dashboard/students` (including student detail), and `/dashboard/teaching-plans`.
- `/dashboard` currently renders the shared role overview. `app/dashboard/layout.tsx` wraps dashboard routes in `DashboardShell` and calls `requireRole` for all `UserRole` values.
- `requireRole` redirects unauthenticated users to `/login`, rejects roles outside the allowed set to `/unauthorized`, and sends `mustChangePassword` sessions to `/account/change-password`.
- `/dashboard/admin` has an additional guard in both its layout and page and currently permits only `SUPER_ADMIN` and `ADMIN`.
- The existing shell selects the administrator navigation as the fallback for roles other than Student and Instructor. That exposes an Administration link to Academic Coordinators despite the admin route guard.
- No instructor or student canonical dashboard route currently exists.
- The working tree already contains modifications and untracked project files. They predate this task; no `.env` contents were read.

## Administrator dashboard phase

- Redesigned `app/dashboard/admin/page.tsx` as a server-rendered institutional overview backed by live Prisma queries for students, instructors, cohorts, enrollments, curricula, curriculum documents, teaching plans, upcoming sessions, and project assessments.
- Added responsive loading and retryable error states in `app/dashboard/admin/loading.tsx` and `app/dashboard/admin/error.tsx`.
- Retained the existing `/dashboard/admin` page and layout role guards (`SUPER_ADMIN` and `ADMIN`), existing routes/APIs, and database structures.
- Reused the shared dashboard panel, metric-card, and empty-state components and existing navigation destinations.
- Validation completed: `npx tsc --noEmit`, targeted ESLint for the three admin route files, and `npm run build`.
- No database changes, secret exposure, integration hand-off, or Instructor/Student dashboard redesign.

## Deferred role-mapping note

The approved plan maps `ACADEMIC_COORDINATOR` from `/dashboard` to `/dashboard/admin`, while also requiring the existing `/dashboard/admin` authorization guard to remain limited to `SUPER_ADMIN` and `ADMIN` unless access is explicitly approved. Following both as written sends Academic Coordinators to `/unauthorized`; broadening the guard would change existing RBAC.

This remains outside the completed admin redesign scope. Do not broaden the admin guard without explicit authorization. Before changing the role-aware redirect, clarify one of these:

1. Preserve current RBAC: map Academic Coordinators to `/dashboard/admin` and retain the resulting unauthorized redirect.
2. Explicitly approve Academic Coordinator access to `/dashboard/admin` (including the intended read/manage permissions).
3. Keep the existing guard and approve a separate canonical landing route for Academic Coordinators.
