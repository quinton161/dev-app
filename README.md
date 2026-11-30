This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Database setup

This project uses PostgreSQL with Prisma 7. Create a PostgreSQL database named
`uncommon_hub`, copy `.env.example` to `.env`, and set `DATABASE_URL` to your
local PostgreSQL connection string. Keep `.env` private; it is ignored by Git.

Then generate the Prisma client and apply the initial migration:

```bash
npx prisma generate
npx prisma migrate dev
```

After starting the development server, verify the connection at
`http://localhost:3000/api/health/db`.

## Authentication setup

Auth.js uses database-backed credentials with bcrypt password hashes and
eight-hour JWT sessions. Copy the authentication variables from
`.env.example` into `.env`, generate a private secret, and choose a private
initial administrator password:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Set the generated value as `AUTH_SECRET` in `.env`, then set
`INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` there. Use a fresh private password of 12-72 UTF-8
bytes (at least 16 characters is recommended). Never put real credentials in
`.env.example` or commit `.env`.

Create the first Super Admin and start the application:

```bash
npm run db:seed
npm run dev
```

Sign in at `/login`. Unauthenticated users are redirected there from
`/dashboard`; `/dashboard/admin` is restricted to Super Admin and Admin
accounts. Other sections can use the same `requireRole` helper.

The login form asks the user to select their existing account type. The
selected role must match the role stored for that email in the database; it
does not grant or change permissions. There is no public signup. Super Admins and Admins create staff accounts at
`/dashboard/staff`; only Super Admins can create Admin and Academic Coordinator
accounts, while Admins can create Instructors only. The initial Super Admin is
created through the seed command. Instructor accounts receive an instructor
profile and employee number. New staff accounts must replace their temporary
password at first sign-in. Super Admins, Admins, and Academic Coordinators can
view the staff list.

Super Admins and Admins register students from the student management page.

Super Admins and Admins can register student accounts at `/dashboard/students`.
Super Admins, Admins, Academic Coordinators, and Instructors can view and
manage student profiles. Managers can update student details, activate or
deactivate accounts, and generate one-time temporary passwords. The temporary
password is displayed only once; share it with the student through a secure
channel. Students must change the temporary password from registration or a
reset before accessing any dashboard page or protected API. Passwords are
hashed with bcrypt, and duplicate email addresses or student numbers are
rejected.

Students can update their own name and email and change their password from
their profile page. Password changes require the current password and a new
password of 12-72 UTF-8 bytes.

## Student profiles and cohorts

Super Admins, Admins, and Academic Coordinators can create and edit cohorts,
assign active instructors, and enroll, complete, or withdraw students at
`/dashboard/cohorts`. Instructors can view only their assigned cohorts and
active rosters. Students can view only cohorts they are enrolled in and their
own student profile.

The cohort models already exist. Student password reset enforcement adds a
`mustChangePassword` user field, so apply the new Prisma migration with
`npx prisma migrate dev` when updating an existing database.

For local testing, `.env.example` includes separate credentials for each
role. Copy those `TEST_*` variables to `.env`, replace every placeholder
password with a unique private password of 12-72 UTF-8 bytes, then set
`SEED_TEST_ACCOUNTS="true"` and run `npm run db:seed`. The seed script is
idempotent, creates the Student and Instructor profiles as well as their user
accounts, and refuses to seed test accounts in production. Test credentials
stay in the ignored `.env` file and must never be committed.

## Curriculum management

Open `/dashboard/curriculum` to manage the academic structure. Super Admins,
Admins, Academic Coordinators, and Instructors can create and edit curriculum
tracks, modules, topics, descriptions, and learning outcomes. The shared Crash
Course is common to all students and is limited to Modules 1-3. Specialisation
tracks begin at Module 4. A student can have one specialisation, assigned or
changed by curriculum managers; the student can view the shared Crash Course
and their assigned specialisation but cannot choose or change the track.
Specialisations with assigned students cannot be deactivated until those
students are reassigned.

Super Admins, Admins, Academic Coordinators, and Instructors can upload PDF or
DOCX source curriculum documents (up to 50 MB) and download the stored original.
Uploads are private and are sent for AI processing only when a curriculum
manager explicitly starts analysis. By default, files are stored in the
ignored `private-data/curriculum` directory outside the public web root. Set
`CURRICULUM_UPLOAD_DIR` to use a different persistent private directory. Back
up this directory alongside the PostgreSQL database.

### AI curriculum drafts and teaching plans

Set `GEMINI_API_KEY` in the ignored local `.env` file and optionally set
`GEMINI_MODEL` (defaults to `gemini-flash-latest`). Never put a real key in
`.env.example`, source control, or chat. The application sends the key to
Google Gemini only in the `x-goog-api-key` request header.

Uploading a PDF or DOCX does not send it to Google. When an authorized
curriculum manager chooses **Analyze with Gemini**, the application extracts
readable text locally and sends that text to Gemini. Scanned PDFs without
selectable text need OCR first. A single analysis accepts up to 300,000
extracted characters; larger documents should be split into smaller files.
Analysis creates a validated, editable JSON draft; it does not change the live
curriculum tables or publish content.
Generated source titles, outcomes, activities, and assessments are checked
against exact text excerpts before the draft is saved. The original upload
remains private and unchanged. Reviewing and saving a draft is available in the
Curriculum page; administrator approval and publishing are a later workflow.

AI-generated weekly teaching plans are also saved as `DRAFT` and are not
published. The approval workflow is not implemented yet.

When schema changes add migrations, apply them to an existing database with
`npx prisma migrate deploy` (or `npx prisma migrate dev` during development),
then regenerate the Prisma client with `npx prisma generate`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
