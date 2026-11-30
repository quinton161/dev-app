# UHMS — Existing system audit and dashboard upgrade plan

Prepared before any dashboard redesign, as required by the development plan.
Purpose: give the implementation a factual inventory of what already exists so
nothing is duplicated, renamed or deleted while the four dashboard prompts are
delivered in order.

Date: 26 November 2026

---

## 1. Verified technology stack

| Concern | What the project actually uses |
| --- | --- |
| Framework | Next.js 16.4.6 (App Router, `app/`), React 19.3 |
| Language | TypeScript 5, strict mode, `@/*` → project root |
| Styling | Tailwind CSS 4.3 via `@import "tailwindcss"` and `@theme inline` tokens in `app/globals.css` |
| Database | PostgreSQL with Prisma 7.10 (`@prisma/adapter-pg`, generated client in `src/generated/prisma`) |
| Auth | NextAuth/Auth.js v5 beta (`auth.ts`), Prisma-backed credentials, bcryptjs, JWT sessions |
| Validation | Zod 4 |
| Icons | lucide-react |
| Documents | mammoth (DOCX), pdf-parse (PDF), local private storage |
| AI | Google Gemini via `GEMINI_API_KEY` (server-only, `src/lib/gemini.ts`) |
| Charts | none installed — charts must stay dependency-free (SVG/CSS) |
| Tests | single unit test: `src/lib/curriculum-extraction.test.ts` |

Run: `npm run dev` · `npm run build` · `npm run lint` · `npm run db:seed`.
Database setup: `npx prisma migrate dev`, health check at `/api/health/db`.

---

## 2. Roles and permissions (existing)

`UserRole` = `SUPER_ADMIN`, `ADMIN`, `ACADEMIC_COORDINATOR`, `INSTRUCTOR`,
`STUDENT`.

| Capability | Roles | Enforced by |
| --- | --- | --- |
| Sign in, force password change | all | `auth.ts`, `requireRole` in `src/lib/authorization.ts` |
| Register students, reset passwords | SUPER_ADMIN, ADMIN | `src/lib/student-access.ts` |
| View student profiles | SUPER_ADMIN, ADMIN, COORDINATOR, INSTRUCTOR | `studentManagementRoles` |
| Create/edit cohorts, enrollments | SUPER_ADMIN, ADMIN, COORDINATOR | `src/lib/cohort-access.ts` |
| Create/edit curriculum, upload/analyse documents | SUPER_ADMIN, ADMIN, COORDINATOR, INSTRUCTOR | `src/lib/curriculum-access.ts` |
| View own cohorts (instructor) / own cohorts (student) | role-scoped | `visibleCohortWhere()` |
| Create staff accounts | SUPER_ADMIN any staff role; ADMIN instructors only | staff API + page |
| Role dashboards | per role | `app/dashboard/*/layout.tsx` + `requireRole` |

Students never see other students' data; instructors are scoped through
`instructorId`/`userId`. Any new dashboard query must reuse these helpers.

---

## 3. Database models (complete)

`User`, `Student`, `Instructor`, `Cohort`, `Enrollment`, `Curriculum`,
`CurriculumDocument`, `CurriculumModule`, `CurriculumTopic`, `TeachingPlan`,
`TeachingPlanItem`, `ProjectAssessment`.

Enums: `UserRole`, `CohortStatus`, `EnrollmentStatus`, `CurriculumType`
(`CRASH_COURSE` | `SPECIALISATION`), `CurriculumDocumentStatus`.

Nine migrations applied, latest `20261125143742_project_assessments`.

**Important gaps for later prompts (no schema exists yet):** courses,
timetable slots, attendance, assignments/submissions, weekly tests and
questions, grades/results, daily/weekly teaching reports, notifications,
instructor final scores, audit of curriculum approvals. These need additive
migrations in Prompts 2–4 — never destructive changes.

---

## 4. Routes that already exist

### Pages

| Route | Purpose | Roles |
| --- | --- | --- |
| `/login` | Credentials sign-in with role selector | public |
| `/unauthorized` | Access denied | signed-in |
| `/account/change-password` | Forced/voluntary password change | signed-in |
| `/dashboard` | Redirects to the role home | all |
| `/dashboard/admin` | Live institutional overview (real counts, 2 breakdown charts, quick links) | SUPER_ADMIN, ADMIN |
| `/dashboard/coordinator` | Placeholder workspace with live links | COORDINATOR |
| `/dashboard/instructor` | Placeholder workspace with live links | INSTRUCTOR |
| `/dashboard/student` | Placeholder workspace with live links | STUDENT |
| `/dashboard/students` | Student register + creation form + metrics | SUPER_ADMIN, ADMIN, COORDINATOR, INSTRUCTOR |
| `/dashboard/students/[studentId]` | Student record, account controls, specialisation, project assessment panel | as above |
| `/dashboard/staff` | Staff list + creation form | SUPER_ADMIN, ADMIN, COORDINATOR |
| `/dashboard/cohorts` | Cohort list + form | as permissions |
| `/dashboard/cohorts/[cohortId]` | Cohort detail + enrollment manager | as permissions |
| `/dashboard/curriculum` | Tracks, modules, topics, documents, AI drafts | managers |
| `/dashboard/teaching-plans` | Weekly plans + AI generation + assessment | managers |
| `/dashboard/calendar` | Teaching-plan items grouped by day | all roles (scoped) |
| `/dashboard/reports` | Cohort/enrolment/assessment summary table | SUPER_ADMIN, ADMIN, COORDINATOR, INSTRUCTOR |

### API routes (all under `/api`)

- `auth/[...nextauth]`, `account/password`, `health/db`
- `cohorts`, `cohorts/[cohortId]`, `cohorts/[cohortId]/enrollments`,
  `cohorts/[cohortId]/enrollments/[studentId]`
- `curriculum`, `curriculum/[curriculumId]`,
  `curriculum/[curriculumId]/modules`, `.../modules/[moduleId]`,
  `.../modules/[moduleId]/topics`, `.../topics/[topicId]`
- `curriculum/documents`, `.../[documentId]`, `.../download`, `.../extract`
- `students`, `students/[studentId]`, `.../reset-password`, `.../specialisation`
- `staff`, `project-assessments`
- `teaching-plans`, `teaching-plans/[planId]/assessment`

---

## 5. Completed features (keep working)

1. Credentials auth, eight-hour JWT sessions, forced first-login password
   change, inactive-account rejection.
2. Role-based access control on pages and APIs; student self-service profile
   and password change.
3. Staff account creation with role rules (Super Admin vs Admin limits),
   temporary passwords.
4. Student registration, student numbers, activation/deactivation, one-time
   temporary passwords, specialisation assignment.
5. Cohorts, enrolments (enroll/complete/withdraw), instructor assignment.
6. Curriculum tracks (Crash Course Modules 1–3 vs Specialisation 4+), modules,
   topics, learning outcomes, activation rules.
7. Private PDF/DOCX upload (50 MB), local storage outside the web root,
   download, text extraction, Gemini analysis into validated editable drafts
   with transcript-anchored checks.
8. Weekly teaching plans with generated items, editable, `DRAFT` status,
   Friday assessment payload.
9. Calendar derived from teaching-plan items, scoped by role.
10. Project assessments (GitHub repo URL + AI JSON report) attached to
    students, with a per-student panel.
11. Reports summary of cohorts/enrolments/plans/assessments.
12. Shared UI primitives: `PageHeader`, `MetricCard`, `Panel`, `EmptyState`,
    `LoadingState`, `StatusBadge`, `PageFrame`, `formatLabel`.

---

## 6. Design system delivered in this stage (Prompt 1)

- `app/globals.css` — UHMS tokens: navy/blue/sidebar colours, canvas, surface,
  hairline, panel/raised shadows, shared focus ring, reduced-motion support.
- `src/components/uhms/primitives.tsx` — extended, all previous exports and
  signatures preserved: `PageFrame`, `PageHeader`, `Panel`, `MetricCard`,
  `EmptyState`, `LoadingState`, `StatusBadge`, `formatLabel`, plus
  `SectionHeading`, `Card`, `StatGrid`, `Skeleton`, `buttonClass`, `Button`,
  `inputClass`, `Field`, `DataTable`, `ProgressBar`, `BarChart`, `TrendChart`.
- `src/components/uhms/modal.tsx` — accessible dialog (Escape, focus restore,
  scroll lock).
- `app/dashboard/dashboard-shell.tsx` — Google Drive-inspired shell: gradient
  blue sidebar with grouped sections and active pill, breadcrumb + search,
  notifications, profile menu, mobile drawer.

No database, API, auth or permission behaviour was changed by this stage.

---

## 7. Gap analysis for the remaining prompts

### Administrator (Prompt 2)
Have: student/staff/cohort/curriculum/plan administration, calendar, basic
reports, project assessments.
Need: courses entity, timetable, assignment & weekly-assessment management,
results/grades views, AI planner wizard (curriculum + cohort + dates + teaching
days + hours + instructors → approve schedule), institutional analytics
(completion rate, averages, trends, coverage), user accounts/roles/settings
screens, notification centre.
Schema additions required (assignments, submissions, tests, marks, reports,
approval flags, timetable).

### Instructor (Prompt 3)
Have: scoped cohorts/students, curriculum view, teaching plans, calendar,
project assessment review.
Need: daily lesson execution records (completed/partial/not completed, topics
actually covered, understanding, challenges), attendance, assignment creation
and submission marking, weekly test marking, daily/weekly teaching reports
feeding curriculum tracking, instructor final score override with reason.

### Student (Prompt 4)
Have: dashboard placeholder, own curriculum, calendar, cohort view, password.
Need: personalised overview, daily/weekly learning plans, assignment
submission (files/links/GitHub), project tracking and AI feedback views,
result/grades history, progress charts, notifications.

### Cross-cutting
Notifications, Friday-as-assessment-day rule in all calendar views, approval
workflow for generated schedules, and shared academic records so admin,
instructor and student read the same data.

---

## 8. Delivery order (do not merge into one change)

1. **Master design system** — delivered in this stage; verify visually.
2. **Administrator dashboard** — extend schema (additive), then redesign.
3. **Instructor dashboard** — lesson delivery, marking, reports.
4. **Student dashboard** — personalised learning portal.

Each stage: typecheck → lint → run the app → verify role-scoped access, then
proceed.

---

## 9. Stage 2 delivered — Administrator dashboard

### Additive database changes (migration `20261126093518_assignments_and_grades`)

New enums: `AssignmentKind` (`ASSIGNMENT`, `WEEKLY_TEST`, `PROJECT`),
`AssignmentStatus` (`DRAFT`, `PUBLISHED`, `CLOSED`), `SubmissionStatus`
(`SUBMITTED`, `GRADED`).

New models: `Assignment` (cohort, optional curriculum/module/topic, kind,
status, due date, max score, author), `Submission` (unique per student and
assignment, optional GitHub URL, optional content), `Grade` (score, max score,
feedback, grader). Existing tables and rows were untouched.

These are the shared academic records required by Prompts 3 and 4: instructors
mark submissions, students submit work, administrators monitor both.

### Administrator screens

- `/dashboard/admin` — rewritten overview: students, active instructors,
  curriculum tracks, published assessments, active enrolment counts, plans
  awaiting approval, pending project reviews, weekly performance trend from
  recorded grades, next fourteen days of scheduled lessons with Friday
  assessment flags, cohort table and quick actions.
- `/dashboard/admin/assessments` — assignment and weekly-test register: create
  drafts, publish, close, reopen, live submission counts per cohort, average
  score per assessment, filters by status and type. Weekly tests are validated
  server-side to fall on a Friday.
- `/dashboard/admin/grades` — results register (latest 100 marks with grader and
  date), students averaging below 50%, and the GitHub project assessment
  register linking to each student record.
- `/dashboard/admin/analytics` — enrolment completion rate, average score,
  topics delivered vs. planned, active cohorts, weekly performance trend,
  performance by cohort, curriculum coverage bars, instructor delivery table
  (plans, approvals, lessons delivered) and outstanding submissions.
- Admin navigation regrouped into Overview / Academic management / Assessment /
  Reporting. Only routes that exist are linked.

### Shared improvements

- `/dashboard/calendar` — day, week and month views with previous/next/today
  navigation, cohort and instructor filters, responsive month grid, and Friday
  cells marked as assessment days. Role scoping preserved.
- `/dashboard/teaching-plans` — administrators and super administrators can now
  approve or withdraw approval on a generated plan (new
  `PATCH /api/teaching-plans/[planId]`), with the plan status shown.

### APIs added

- `GET/POST /api/assignments` — role-scoped listing; creation with Zod
  validation, cohort-ownership checks and Friday rule for weekly tests.
- `PATCH/DELETE /api/assignments/[assignmentId]` — status transitions and draft
  deletion (blocked once submissions exist).
- `PATCH /api/teaching-plans/[planId]` — approval, restricted to Super Admin and
  Admin.

### Verification

`npx prisma migrate dev` applied cleanly; `npx prisma generate`; `npx tsc
--noEmit` exit 0; `npm run build` exit 0 with all new routes listed; dev server
served `/login` 200, protected routes redirect to login (307) and an
authenticated admin render returned 200 with no server errors. Pages were not
inspected visually while signed in.

---

## 10. Stage 3 delivered — Instructor dashboard

### Additive database changes (migration `20261126095608_instructor_teaching_records`)

New enums: `LessonStatus` (`COMPLETED`, `PARTIAL`, `NOT_COMPLETED`) and
`AttendanceStatus` (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`).

New models:

- `LessonRecord` — one per teaching-plan item: outcome, topics actually
  covered, student understanding, challenges, outstanding activities and a
  required explanation when a lesson deviates from the plan.
- `Attendance` — one row per student per lesson record, unique per pair.
- `TeachingReport` — daily or weekly report per cohort with planned/covered
  topics, practical work, participation, achievements, challenges, outstanding
  work and next steps.
- `Achievement` — student milestones awarded by an instructor, visible to the
  student.

`ProjectAssessment` gained nullable `instructorScore`, `instructorFeedback`,
`overrideReason`, `reviewedById` and `reviewedAt`. Existing rows and the AI
`assessmentJson` are unchanged.

Recording a lesson also updates `TeachingPlanItem.status`
(`COMPLETED` / `IN_PROGRESS` / `PLANNED`), which feeds the administrator's
curriculum-coverage analytics.

### Instructor screens

- `/dashboard/instructor` — live overview: students, today's lessons, marking
  queue, student average, upcoming lessons, Friday tests, unrecorded past
  lessons and pending project reviews, plus the cohort table.
- `/dashboard/instructor/lessons` — daily lesson plans with recording modal:
  outcome, topics covered, understanding, challenges, outstanding work,
  deviation explanation (required unless completed) and per-student attendance.
- `/dashboard/instructor/assignments` — create and publish assignments and
  Friday tests for the instructor's own cohorts, reusing the shared assessment
  register component.
- `/dashboard/instructor/marking` — marking queue (submissions with score and
  feedback) and GitHub project reviews showing the AI report, the
  instructor's final score, feedback and a required override reason when the
  score differs from the AI recommendation.
- `/dashboard/instructor/students` — progress table (average, work submitted,
  attendance rate, achievements), a learning-difficulties panel for students
  below 50%, and achievement recording.
- `/dashboard/instructor/reports` — daily and weekly teaching reports;
  weekly reports automatically merge topics, achievements, challenges,
  outstanding work and next steps from that week's daily reports.

Instructor navigation now follows My teaching / Student management /
Assessment / Reporting, with only implemented routes linked.

### APIs added

- `GET/PATCH /api/teaching-plan-items/[itemId]` — lesson record and attendance
  upsert, with cohort ownership checks and the deviation rule.
- `GET/POST /api/teaching-reports` — scoped report list and submission.
- `PATCH /api/submissions/[submissionId]` — mark a submission with feedback.
- `PATCH /api/project-assessments/[assessmentId]` — instructor final score,
  feedback and override reason.
- `GET/POST /api/achievements` — role-scoped achievements.

### Verification

Migration applied and client regenerated; `npx tsc --noEmit` exit 0;
`npm run lint` exit 0 (warnings only, all pre-existing unused imports);
`npm run build` exit 0 with all five instructor routes; new Prisma queries
executed against the live database; dev server serves `/login` 200 and every
instructor route redirects to login when signed out, with no server errors.
Signed-in screens were not visually inspected.

---

## 11. Stage 4 delivered — Student dashboard

### Additive database changes (migration `20261126102737_student_submission_attachments`)

`Submission` gained nullable attachment metadata: `attachmentName`,
`attachmentKey`, `attachmentMime` and `attachmentSize`. No table, row or
column was removed or renamed.

Attachments are stored privately under `private-data/submissions` (configurable
with `SUBMISSION_UPLOAD_DIR`), are validated by extension and file signature
(PDF, DOCX, ZIP, PNG, JPG, TXT), capped at 15 MB, and are only served through an
authorised download route with `Content-Disposition: attachment` and
`X-Content-Type-Options: nosniff`.

### Student screens

- `/dashboard/student` — welcome overview: average score, attendance, work to
  hand in and achievements; today's lessons with objectives; current module and
  module coverage; upcoming lessons; pending assessments; the next Friday
  test; latest results with feedback; achievements; project feedback; and the
  student's active cohorts.
- `/dashboard/student/assignments` — every published assignment, project and
  Friday test for the student's active cohorts. Filters for all work, work to
  hand in, submitted and graded. Students hand in a repository URL, notes/links
  and an attachment, can update an unmarked submission, download their
  attachment, and see marks and feedback.
- `/dashboard/student/projects` — project tracking. Students submit a public
  GitHub repository (queued as `PENDING` for the instructor), read the AI
  analysis (strengths, improvements, component scores, overall score) and the
  instructor's final score, feedback and override note.
- `/dashboard/student/results` — results register with percentages, performance
  trend, per-cohort averages, written feedback, and work still awaiting marks.
- `/dashboard/student/progress` — curriculum coverage per module, attendance
  breakdown (present/late/absent/excused), on-time hand-in rate, project
  journey and the achievement timeline.
- `/dashboard/student/notifications` — live alerts derived from the student's
  own records: deadlines, published results, achievements, project reviews and
  upcoming lessons.

Student navigation now follows My learning / My work / Assessments / My
progress, linking only implemented routes. The dashboard notification bell now
loads role-scoped live alerts from the API instead of showing a placeholder.

### APIs added

- `POST /api/submissions` — student hand-in (multipart): cohort/enrolment and
  published-status checks, late detection, attachment storage, one submission
  per assignment, and refusal to overwrite already-marked work.
- `GET /api/submissions/[submissionId]/attachment` — download restricted to the
  owning student or academic staff who teach that cohort.
- `POST /api/project-assessments/submissions` — student GitHub project
  submission, validated to github.com, queued as `PENDING` for instructor
  review with duplicate-pending protection.
- `GET /api/notifications` — role-scoped live alerts for students, instructors
  and administrators/coordinators, with `Cache-Control: private, no-store`.

### Verification

Migration applied and client regenerated; `npx tsc --noEmit` exit 0;
`npm run lint` exit 0 (14 warnings only, all pre-existing unused imports);
`npm run build` exit 0 listing all six student routes and the new APIs. The new
Prisma queries (profile, scoping, notifications, coverage, assignments) were
executed against the live database. The dev server serves `/login` 200; every
student route redirects signed-out requests to login (307); `/api/notifications`
and `POST /api/submissions` return 401 when signed out. Signed-in screens were
not visually inspected and the demo database still contains no active
enrollment for the seeded student, so most panels show their empty states.

## 12. Stage 5 — Registration, sign-in and account recovery

### Registration policy

UHMS is an institutional system, so public registration can only ever create a
student account, and never an account that is usable immediately:

- **Students** register publicly. The account, student record and student number
  are created in `PENDING` state with `isActive = false`. An `APPROVED`
  administrator decision sets `isActive`, `emailVerifiedAt` and `reviewedAt`;
  a `REJECTED` decision keeps the record but permanently prevents sign-in.
- **Instructors and staff** join with a one-time invitation code issued by a
  `SUPER_ADMIN` or `ADMIN`. The role, and the instructor's employee number, come
  from the invitation record. A code can be bound to one email address, expires
  after 14 days and is consumed on first use.
- The browser never submits a role. `SUPER_ADMIN` is not invitable and cannot be
  created through any public flow; `ADMIN` may only invite instructors and
  students.

The registration form also collects full name, phone number with country code
(stored in E.164 form, trunk zero removed except for Italy), an optional unique
username usable at sign-in, password plus confirmation, and the terms agreement
(timestamped on the user).

### Data model (additive migration `20261126120000_registration_and_recovery`)

- `User`: `phone`, `phoneCountry`, `username` (unique), `emailVerifiedAt`,
  `termsAcceptedAt`, `registrationStatus`, `registrationRef`, `reviewedAt`.
- `RegistrationInvitation`: hashed single-use token, role, optional email and
  employee code, expiry, creator and accepting user.
- `PasswordReset`: `REQUESTED` → `ISSUED` → `USED`, with SHA-256 token hash and
  one-hour expiry. Issuing a new link cancels earlier unused links.
- `AuthAttempt`: database-backed fixed-window rate limiting (registration,
  recovery requests, reset attempts).

### Flows

1. **Register** (`/register`) — split-screen page with the blue/cyan welcome
   panel and a white form. On success a pending student is shown a registration
   reference and next steps; an invited user is told the account is ready.
2. **Verify** (`/verify-email`) — server-rendered status lookup by reference:
   pending, approved (with a sign-in action) or declined. Email addresses are
   masked.
3. **Sign in** (`/login`) — redesigned split-screen form. The identifier can be
   the account email or username; the account type selector is still required by
   the credentials provider, and `auth.ts` rejects inactive, rejected, wrong-role
   accounts. `mustChangePassword` handling is unchanged.
4. **Recover** (`/forgot-password`, `/reset-password?token=`) — this deployment
   has no mail transport, so a request is recorded for the academic office and
   an administrator issues a one-time link from the staff console. Only active
   accounts can request or use a link, and a new password cannot equal the old
   one.
5. **Staff console** (`/dashboard/staff`) — registration approval, invitation
   issuance (code and link shown once), and password reset request handling,
   with live counts. Direct staff creation with a temporary password remains
   available and unchanged.

### APIs

- `POST /api/register` — public student registration or invitation acceptance.
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`.
- `GET /api/staff/registrations`, `PATCH /api/staff/registrations/[userId]`.
- `GET|POST /api/staff/invitations`.
- `GET /api/staff/password-resets`, `POST /api/staff/password-resets/[resetId]`
  (issue or reissue a one-time link).

### Verification

Migration applied with `prisma migrate deploy` and the client regenerated;
`npx tsc --noEmit` exit 0; `npm run lint` exit 0 (12 pre-existing warnings);
`npm run build` exit 0 listing `/register`, `/login`, `/forgot-password`,
`/reset-password` and `/verify-email`. Live checks against the running app and
real database passed 9/9: pending student creation with E.164 phone and student
number, duplicate email 409, missing terms 400, invitation acceptance creating
an active instructor with the invited employee number, invitation single-use
rejection, pending status visible on `/verify-email`, password reset accepted
and hashed, and reset token replay rejected. Signed-in administrator screens
were not visually inspected because no administrator credentials were used in
this session.

### Outstanding

- Email delivery is not configured, so verification is an administrative
  decision and reset links are shared out of band. Wiring an SMTP/API mail
  provider would let both flows send their own messages.
- Stage 6 delivers the lesson-plan upload and calendar generation feature
  (roadmap items 6–10); see section 13.

## 13. Stage 6 — AI lesson-plan upload and automatic academic calendar

Instructors upload the teaching plan they already use. The document text is
extracted, read by Gemini against a strict schema, matched to the approved
curriculum, checked for clashes and presented as a draft calendar. Only an
explicit approval by a member of academic staff publishes it, and the
published plan is the single source every dashboard reads.

### Flow

1. `POST /api/lesson-plans/uploads` stores the file privately under
   `private-data/lesson-plans`, records its SHA-256, cohort, curriculum,
   teaching week and IANA time zone, and links it to the plan of the previous
   published upload for the same cohort.
2. `POST /api/lesson-plans/uploads/{id}/analyze` extracts text (PDF, DOCX, TXT,
   Markdown) and sends it to Gemini with a JSON-only schema. Every extracted
   title, objective, activity, date, time and zone must appear in the document
   text; anything that does not is dropped, and missing dates or times stay
   `null` instead of being guessed.
3. The draft is matched to curriculum modules and topics by title, compared
   with the previous published plan (added / changed / removed / unchanged),
   and scanned for conflicts: duplicate sessions, overlapping times,
   double-booked cohorts, invalid durations, sessions outside teaching hours,
   and missing dates or times.
4. `PATCH /api/lesson-plans/uploads/{id}` saves instructor edits.
5. `POST /api/lesson-plans/uploads/{id}/publish` re-checks conflicts, then, in
   one transaction, creates or updates the `TeachingPlan` (`APPROVED`, with
   approver and timestamp) and rebuilds its items. Retitled or moved lessons
   update the existing row for that date, lessons that were delivered keep
   their record, and removed lessons are deleted. Earlier uploads are marked
   `SUPERSEDED`.

### Data model (additive migration `20261126140000_lesson_plan_uploads`)

- `LessonPlanUpload` — original name, MIME type, size, SHA-256, storage key,
  version, `previousUploadId`, cohort, curriculum, instructor, uploader,
  week start, time zone, `status` (`UPLOADED`, `EXTRACTING`, `REVIEW_READY`,
  `FAILED`, `PUBLISHED`, `SUPERSEDED`), extraction JSON, error message,
  `publishedAt`, `planId`.
- `TeachingPlanItem` — `startMinutes`, `endMinutes`, `timeZone`,
  `startsAtUtc`, `endsAtUtc`, plus `resources`, `assignments`, `assessments`,
  `isAssessment`.
- `TeachingPlan` — `approvedAt`, `approvedById`.
- `Cohort.timeZone` and `User.timeZone` (default `Africa/Harare`).

Times are stored twice: the local minutes plus the IANA zone they were written
in, and the UTC instants derived with `Intl` (no date library). Each viewer sees
the UTC instant converted to their own zone; the calendar states which zone it
is showing.

### Rules

- Fridays are flagged as weekly assessments and shown as such.
- Conflicts of `error` severity block publishing; warnings are shown and can be
  accepted.
- Students only ever read `APPROVED` plans — the calendar, today/upcoming
  lessons, topic coverage and notifications all filter on plan status.
- Staff access is asymmetric: instructors only see their own cohorts' uploads
  and plans, administrators see all; every route re-checks membership.

### Verification

- `npx tsc --noEmit` clean, `npm run lint` 0 errors (13 pre-existing warnings),
  `npm run build` succeeded.
- End-to-end HTTP smoke test with the seeded instructor and a five-day text
  plan: 13/13 checks — upload (201), Gemini extraction of five lessons with the
  right dates, 09:00–11:00 times, Friday assessment flag, publication with
  `startsAtUtc = 07:00Z` for `Africa/Harare`, revision upload as version 2,
  diff of 1 changed lesson, republication updating 5 items without duplicates,
  and the earlier upload marked `SUPERSEDED`.
- Page and visibility checks: 8/8 — the instructor workspace renders with its
  history, an instructor sees their own draft lesson on the calendar, and a
  student sees neither that draft lesson nor draft items on their dashboard.
- Signed-in screens were checked through the authenticated HTTP responses, not
  visually in a browser.

### Outstanding

- XLSX workbooks are not accepted; only PDF, DOCX, TXT and Markdown are parsed.
  Supporting spreadsheets needs a parser dependency.
- Gemini retired `gemini-2.0-flash`; the working `gemini-2.5-flash` model is now
  the default and `GEMINI_MODEL` can override it.
- A failed extraction keeps the upload and its error message so the instructor
  can retry, but there is no automatic retry queue.
