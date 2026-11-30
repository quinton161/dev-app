**Status**: Approved
**Created**: 2026-11-26
**Mode**: Project planning

## 1. Project Overview

UHMS is an existing Next.js 16 App Router application for managing users, cohorts, curricula, teaching plans, reports, project assessments, document uploads, and role-based academic workflows. The requested change adds explicit role dashboards without replacing existing URLs or disrupting current features.

The implementation will:
- Preserve `/dashboard` as the compatibility entry point and redirect it to the signed-in role's canonical dashboard.
- Add `/dashboard/admin`, `/dashboard/instructor`, and `/dashboard/student`.
- Preserve `/dashboard/admin` as the administrator destination; extend it rather than replacing it.
- Keep all existing page and API routes working.
- Apply password-change enforcement before protected dashboard access.
- Preserve server-side authorization and existing data scoping.

## 2. Requirements & Assumptions

**Approved route contract**
- Keep all existing URLs working.
- `/dashboard` is a role-aware redirect, not a second dashboard implementation.
- Super Admin, Admin, and Academic Coordinator users share the administration dashboard at `/dashboard/admin`.
- Instructor users use `/dashboard/instructor`.
- Student users use `/dashboard/student`.
- Existing `/dashboard/students/:studentId`, `/dashboard/cohorts/:cohortId`, and all feature routes remain valid.

**Assumptions**
- "Admin dashboard" includes Super Admin, Admin, and Academic Coordinator because those roles currently share institutional management permissions, while `/dashboard/admin` continues to enforce only Super Admin and Admin by default.
- Academic Coordinator is not given Super Admin-only routes unless existing authorization already grants access.
- `/dashboard/admin` may serve Super Admin and Admin; `/dashboard/admin` may also present a read/manage view to Academic Coordinators only if the existing layout and authorization are intentionally broadened.
- Dashboard cards and navigation are presentation/read models backed by existing Prisma models and route handlers.
- No new database table is required for dashboard routing.
- Blob/object storage is retained as an external persistence concern for curriculum documents, but the dashboard change does not migrate or rewrite storage behavior.
- The existing password, account, cohort, curriculum, teaching-plan, document, and project-assessment workflows remain authoritative.
- The dashboard should use server-side session checks and server-rendered data queries; secrets and environment values must remain outside source code and logs.

## 3. Existing Application Inventory

### 3.1 Technology and structure
- **Frontend:** Next.js 16.4.6 App Router, React 19.3, TypeScript 5, Tailwind CSS 4.
- **Authentication:** Auth.js/NextAuth credentials, eight-hour JWT session, bcrypt password hashes, role and `mustChangePassword` session fields.
- **API:** Next.js route handlers in `app/api`, backed by Prisma 7.10.1 and PostgreSQL.
- **Document storage:** Private curriculum files in `CURRICULUM_UPLOAD_DIR` or `private-data/curriculum`; PDF/DOCX extraction and optional Gemini analysis.
- **Key shared modules:** `src/lib/authorization.ts`, `cohort-access.ts`, `student-access.ts`, `curriculum-access.ts`, `password-policy.ts`, and `prisma.ts`.

### 3.2 Existing pages and components
- `/` redirects to `/login`.
- `/login` uses `LoginForm` and role-selection credentials.
- `/account/change-password` provides `PasswordChangeForm` and is mandatory when `mustChangePassword` is true.
- `/dashboard` is the shared role overview implemented in `app/dashboard/page.tsx`.
- `/dashboard/admin` is the existing administrator overview implemented by `app/dashboard/admin/page.tsx` and guarded by `app/dashboard/admin/layout.tsx`.
- `/dashboard/staff` is staff account management via `staff/page.tsx` and `staff-form.tsx`.
- `/dashboard/students` is student registration/listing via `students/page.tsx` and `student-form.tsx`.
- `/dashboard/students/[studentId]` is the profile, account controls, enrollment view, and project-assessment panel.
- `/dashboard/cohorts` is cohort management via `cohorts/page.tsx`, `cohort-form.tsx`, and `enrollment-manager.tsx`.
- `/dashboard/cohorts/[cohortId]` is the cohort detail and roster view.
- `/dashboard/curriculum` combines curriculum structure, document upload/extraction, draft review, and specialisation assignment.
- `/dashboard/teaching-plans` contains draft teaching-plan and assessment workflows.
- `/dashboard/calendar` lists role-scoped teaching-plan items.
- `/dashboard/reports` contains institution, cohort, and instructor reporting.
- `/unauthorized` presents the denied-access destination.
- `DashboardShell` provides the shared responsive sidebar/topbar for role-aware navigation.

### 3.3 Existing models
- `User`, `Student`, `Instructor`
- `Cohort`, `Enrollment`
- `Curriculum`, `CurriculumModule`, `CurriculumTopic`, `CurriculumDocument`
- `TeachingPlan`, `TeachingPlanItem`
- `ProjectAssessment`
- Existing enums cover roles, cohort status, enrollment status, curriculum type, and document status.

### 3.4 Existing API route inventory
Existing route-handler families include account/password, Auth.js, cohorts and cohort enrollments, curriculum and curriculum modules/topics/documents/extraction/download, database health, project assessments, staff, students and password/reset/specialisation operations, and teaching plans/assessment operations. They are treated as compatibility endpoints and must retain their current URLs and authorization behavior.

## 4. Route & Navigation Contract

| Existing or proposed URL | Behavior | Access |
|---|---|---|
| `/login` | Existing credentials sign-in | Public |
| `/account/change-password` | Existing mandatory temporary-password flow | Signed-in user when required |
| `/dashboard` | Compatibility redirect to the signed-in role's dashboard; unauthenticated redirect to `/login` | All authenticated roles |
| `/dashboard/admin` | Existing admin page plus role-appropriate institutional summary | SUPER_ADMIN and ADMIN; Academic Coordinator access remains subject to existing authorization |
| `/dashboard/instructor` | New instructor dashboard with assigned cohorts, teaching plans, students, calendar, and reports | INSTRUCTOR |
| `/dashboard/student` | New student dashboard with profile, active enrollments, curriculum/specialisation, and calendar | STUDENT |
| `/dashboard/staff` | Existing staff management | Existing staff authorization |
| `/dashboard/students` | Existing student management | Existing student-management authorization |
| `/dashboard/students/[studentId]` | Existing profile/detail route | Existing owner/manager authorization |
| `/dashboard/cohorts` | Existing cohort management/list | Existing role and scope authorization |
| `/dashboard/cohorts/[cohortId]` | Existing cohort detail | Existing role and scope authorization |
| `/dashboard/curriculum` | Existing curriculum workspace | Existing manager/student authorization |
| `/dashboard/teaching-plans` | Existing teaching-plan workspace | Existing roles |
| `/dashboard/calendar` | Existing role-scoped learning calendar | Existing allowed roles |
| `/dashboard/reports` | Existing role-scoped reports | Existing allowed roles |

Compatibility behavior:
- `/dashboard` redirects by session role: Admin roles to `/dashboard/admin`, Instructor to `/dashboard/instructor`, Student to `/dashboard/student`.
- Existing navigation and links may continue to point at `/dashboard`; if a role returns from a feature to Dashboard, it lands at that role's canonical dashboard after redirect resolution.
- Direct access to a role dashboard is guarded server-side. Cross-role access is denied consistently through existing `/unauthorized` behavior.
- Existing links to `/dashboard/admin` remain functional.
- The password-change redirect takes precedence over dashboard routing.

## 5. Database & API Changes

**No schema change is assumed necessary.**
- Continue using `User.role`, `User.mustChangePassword`, `Student`, `Instructor`, `Cohort`, `Enrollment`, `Curriculum`, `TeachingPlan`, `TeachingPlanItem`, and `ProjectAssessment`.
- Do not add dashboard-specific tables, duplicate role fields, or client-trusted role data.
- `UserRole` remains the source of role truth.

**Data/query changes**
- Reuse existing Prisma relations and counts.
- For `/dashboard/instructor`, scope every query to `Instructor.userId = session.user.id`, then cohort and plan relations.
- For `/dashboard/student`, scope every query to `Student.userId = session.user.id`, active enrollments, assigned specialisation, and the existing Crash Course visibility rule.
- For `/dashboard/admin`, preserve the existing administrator counts and add only queries needed for clear institutional status.
- No current API contract is expected to require a new endpoint; dashboards may perform server-side Prisma reads and continue using existing route handlers for actions.

**API changes only if implementation proves necessary**
- Add or adjust a dashboard summary route only if client-side refetching cannot meet loading or refresh requirements.
- Any such route must authenticate with `auth()`, reject pending password changes, enforce role/scope checks, and use allowlists rather than accepting requested role or cohort IDs.
- Add migration/seed changes only for missing dashboard content fields already identified in implementation; no speculative columns or migrations.

**Preservation**
- Existing feature mutations and document storage remain unchanged.
- Existing `/api/*` URLs and response shapes are retained unless a defect or security issue requires a documented compatibility-safe correction.
- Existing JSON document extraction, Gemini opt-in behavior, private storage, and teaching-plan DRAFT status remain unchanged.

## 6. Design System & UI

**Component Library**: Fluent UI v9
**Existing stack**: React 19, Next.js App Router, and Tailwind CSS 4
**Shared layout contract**
- Build the role dashboard pages within the existing `DashboardShell`.
- Retain its blue/slate visual language, fixed desktop sidebar, mobile overlay, top search area, role identity, and responsive main content.
- Standardize dashboard sections using the same page header, metric-card, table/list, action-card, empty-state, and loading patterns across roles.
- Update navigation so `/dashboard` resolves to a canonical dashboard and role items point to canonical destinations.
- Use accessible labels, keyboard-visible focus states, semantic headings, table headers, and status text.
- Keep action-heavy pages out of dashboard cards; route users to existing feature pages.
- Preserve existing "back" links and add canonical Dashboard links consistently.
- The final component implementation may use the existing Tailwind primitives as the baseline while adopting Fluent UI v9 primitives for shared controls during shared-layout work; no visual redesign of feature screens is required in this phase.

## 7. Implementation Phases

### Phase 1 — Baseline and inventory
**Scope**
- Confirm clean baseline, dependencies, database, authentication, migrations, and test commands.
- Record route and component inventory and capture baseline screenshots/logs for protected flows.
- Identify unauthenticated, wrong-role, and pending-password behavior.
- Verify no secrets are present in source or plan artifacts.

**Acceptance criteria and test gates**
- Project dependencies install and lint/build commands start successfully or all baseline failures are documented.
- Database health route works in the local environment.
- Existing five-role login matrix is known and test accounts are private.
- Existing route inventory is matched against actual files.
- No secret values, `.env` contents, or private credential examples are copied into this plan.
- Gate: baseline inventory and route list are complete before dashboard implementation.

### Phase 2 — Shared design system/layout
**Scope**
- Make `DashboardShell` navigation role-aware and canonical-dashboard-aware.
- Define shared dashboard header, metric card, action card, table, empty, loading, and denied-state patterns.
- Centralize role-to-dashboard mapping and role names.
- Ensure pending password redirects and unauthorized redirects remain first in route access gates.

**Acceptance criteria and test gates**
- `/dashboard` is not a role-specific UI duplicate.
- Each role sees only its permitted navigation.
- Shared layout works on desktop and narrow/mobile viewports.
- Keyboard navigation and visible focus states pass basic accessibility checks.
- Admin, Instructor, and Student shell navigation do not expose denied routes as primary actions.
- Gate: shared layout and route mapping pass authorization and responsive smoke tests.

### Phase 3 — Admin dashboard
**Scope**
- Keep `/dashboard/admin` compatible and expand or normalize its institutional overview.
- Reuse the existing admin counts and management links.
- For Super Admin/Admin, retain staff, students, cohorts, curriculum, teaching plans, reports, and administration.
- Keep the existing `/dashboard/admin` layout guard and no broadened access without explicit authorization verification.
- Preserve existing admin back links and feature routes.

**Acceptance criteria and test gates**
- `/dashboard/admin` remains accessible to existing Super Admin/Admin users.
- Existing eight aggregate metrics and six management destinations continue to render.
- Academic Coordinator behavior matches current permissions and never bypasses a layout/API guard.
- Unauthorized roles redirect or receive the existing unauthorized result.
- All existing admin links remain compatible.
- Gate: admin route smoke test passes for authorized and denied roles.

### Phase 4 — Instructor dashboard
**Scope**
- Add `/dashboard/instructor`.
- Display assigned active/relevant cohorts, teaching plans, assigned student count, and calendar/report shortcuts.
- Reuse existing cohort, teaching-plan, calendar, and report scoping rules.
- Keep My Cohorts, Teaching Plans, Learning Calendar, Reports, and My Students navigation.

**Acceptance criteria and test gates**
- Instructors can access only their assigned cohorts and related rosters/plans.
- Aggregate counts and links match server data.
- Instructor dashboard cannot reveal unassigned student/cohort records.
- Direct access to `/dashboard/student` or `/dashboard/admin` is denied unless an explicit role grant exists.
- Existing instructor pages remain usable from canonical dashboard navigation.
- Gate: instructor dashboard passes role-scope and cross-cohort isolation tests.

### Phase 5 — Student dashboard
**Scope**
- Add `/dashboard/student`.
- Display the signed-in student's profile summary, active enrollments, assigned specialisation, shared Crash Course access, and upcoming learning items.
- Link to `/dashboard/students/[ownStudentId]`, `/dashboard/cohorts`, `/dashboard/curriculum`, and `/dashboard/calendar`.
- Retain student restrictions on curriculum selection and cohort/profile visibility.

**Acceptance criteria and test gates**
- Student dashboard is accessible only to STUDENT.
- The page loads the owner's `Student` record and never an arbitrary student ID.
- Active enrollments, profile, specialisation, and calendar items match database scope.
- A student cannot see other students' profiles or unassigned curricula.
- Existing account/password and profile routes continue to work.
- Gate: student dashboard passes owner-only and data-isolation tests.

### Phase 6 — Integration and test hardening
**Scope**
- Implement `/dashboard` role redirect and verify login-to-dashboard behavior.
- Add or update authorization, route, build, lint, and database smoke tests.
- Check existing API handlers for role regressions.
- Add loading, unauthorized, empty, and pending-password coverage.
- Produce final route compatibility and regression evidence.

**Acceptance criteria and test gates**
- Unauthenticated `/dashboard` and new dashboards redirect to `/login`.
- Pending-password users redirect to `/account/change-password` before dashboard content.
- Signed-in role mappings are correct for all five roles.
- Existing URLs return 200 or the documented redirect/denied result with no broken links.
- Existing feature mutations and downloads remain functional.
- Production build, lint, and available test suites pass or failures are triaged by severity.
- Database migrations are unchanged unless separately justified.
- Gate: all role, route, scope, build, lint, and regression checks pass before plan approval and scaffold handoff.

## 8. Acceptance Criteria

- `/dashboard` redirects based on signed-in role and preserves unauthenticated/password-change behavior.
- `/dashboard/admin`, `/dashboard/instructor`, and `/dashboard/student` exist and are server-protected.
- Existing routes and links are not removed or renamed.
- Navigation is role-specific and no dashboard content leaks cross-role data.
- Existing feature pages retain their existing data authorization and mutations.
- No Prisma schema/API change is mandatory for the routing upgrade.
- Shared UI is consistent across dashboard pages and responsive.
- `/dashboard/admin` remains the compatibility destination for existing administrator links.
- The implementation has route, authorization, scope, empty-state, and build test evidence.

## 9. Risks & Mitigations

- **Risk: role mapping ambiguity for Academic Coordinator.** Mitigation: map it to `/dashboard/admin` for the landing route while retaining existing route-level permissions.
- **Risk: `/dashboard/admin` layout currently restricts only Super Admin/Admin.** Mitigation: do not silently broaden its guard; separately verify if Academic Coordinator membership is approved.
- **Risk: dashboard data leaks due to client-side role checks.** Mitigation: enforce authorization and data scope in server components and route handlers.
- **Risk: stale session role or inactive account.** Mitigation: preserve JWT refresh behavior and existing active-account rejection.
- **Risk: temporary-password users reach dashboard content.** Mitigation: place password-change checks ahead of dashboard rendering and test every protected route.
- **Risk: UI scope grows into feature redesign.** Mitigation: limit phase work to dashboard shells/cards/navigation and reuse existing feature pages.

## 10. Delivery Checklist

- [ ] Requirements confirmed.
- [ ] Baseline inventory and test matrix complete.
- [ ] Shared dashboard layout and role mapping complete.
- [ ] Admin dashboard compatibility verified.
- [ ] Instructor dashboard data scoped.
- [ ] Student dashboard owner-only data scoped.
- [ ] Existing routes and APIs remain compatible.
- [ ] Database and API changes are limited to proven need.
- [ ] Acceptance criteria and test gates have evidence.
- [ ] Build, lint, route smoke, and role authorization checks pass.
- [ ] No secrets or private credentials are introduced.
- [ ] User explicitly approves this plan before implementation.
