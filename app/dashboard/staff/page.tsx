import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import StaffForm from "./staff-form";
import { InviteStaff } from "./invite-staff";
import {
  RegistrationRequests,
  type RegistrationRow,
} from "./registration-requests";
import {
  PasswordResetRequests,
  type ResetRequestRow,
} from "./password-reset-requests";
import AccountActions from "@/src/components/uhms/account-actions";
import {
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
  StatusBadge,
  formatLabel,
} from "@/src/components/uhms/primitives";

const staffViewRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

type StaffRole = "ADMIN" | "ACADEMIC_COORDINATOR" | "INSTRUCTOR";
type InviteRole = "INSTRUCTOR" | "STUDENT" | "ADMIN" | "ACADEMIC_COORDINATOR";

export default async function StaffPage() {
  const session = await requireRole(staffViewRoles);
  const hubFilter = await activeHubFilter(session);
  const canReview =
    session.user.role === UserRole.SUPER_ADMIN ||
    session.user.role === UserRole.ADMIN;

  const allowedRoles: StaffRole[] =
    session.user.role === UserRole.SUPER_ADMIN
      ? [UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.ACADEMIC_COORDINATOR]
      : session.user.role === UserRole.ADMIN
        ? [UserRole.INSTRUCTOR]
        : [];

  const inviteRoles: InviteRole[] =
    session.user.role === UserRole.SUPER_ADMIN
      ? [UserRole.INSTRUCTOR, UserRole.STUDENT, UserRole.ADMIN, UserRole.ACADEMIC_COORDINATOR]
      : [UserRole.INSTRUCTOR, UserRole.STUDENT];

  const staff = await prisma.user.findMany({
    where: {
      role: {
        in: [
          UserRole.ADMIN,
          UserRole.ACADEMIC_COORDINATOR,
          UserRole.INSTRUCTOR,
        ],
      },
      ...hubFilter,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      instructor: { select: { employeeCode: true } },
    },
  });

  const registrationRows: RegistrationRow[] = canReview
    ? (
        await prisma.user.findMany({
          where: { registrationStatus: "PENDING", ...hubFilter },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            username: true,
            createdAt: true,
            student: { select: { studentCode: true } },
          },
        })
      ).map((registration) => ({
        id: registration.id,
        name: `${registration.firstName} ${registration.lastName}`.trim(),
        email: registration.email,
        phone: registration.phone,
        username: registration.username,
        studentCode: registration.student?.studentCode ?? null,
        submittedAt: registration.createdAt.toISOString(),
      }))
    : [];

  const resetRows: ResetRequestRow[] = canReview
    ? (
        await prisma.passwordReset.findMany({
          where: {
            status: { in: ["REQUESTED", "ISSUED"] },
            user: hubFilter,
          },
          orderBy: { requestedAt: "desc" },
          take: 30,
          select: {
            id: true,
            status: true,
            requestedAt: true,
            user: {
              select: { firstName: true, lastName: true, email: true },
            },
          },
        })
      ).map((request) => ({
        id: request.id,
        status:
          request.status === "ISSUED" ? ("ISSUED" as const) : ("REQUESTED" as const),
        requestedAt: request.requestedAt.toISOString(),
        name: `${request.user.firstName} ${request.user.lastName}`.trim(),
        email: request.user.email,
      }))
    : [];

  const instructorCount = staff.filter(
    (person) => person.role === UserRole.INSTRUCTOR,
  ).length;
  const adminCount = staff.filter(
    (person) => person.role === UserRole.ADMIN,
  ).length;

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Administration"
        title="Staff & access"
        description="Manage staff accounts, invitation codes, student registrations and password recovery in one place."
      />

      <StatGrid columns={canReview ? 4 : 2}>
        <MetricCard label="Total staff" value={staff.length} />
        <MetricCard label="Instructors" value={instructorCount} />
        {canReview ? (
          <MetricCard
            label="Registrations to review"
            value={registrationRows.length}
            detail={
              registrationRows.length > 0
                ? "Waiting for identity verification"
                : "No pending student registrations"
            }
            tone={registrationRows.length > 0 ? "amber" : "blue"}
          />
        ) : null}
        {canReview ? (
          <MetricCard
            label="Password reset requests"
            value={resetRows.length}
            detail={
              resetRows.length > 0
                ? "Awaiting a one-time link"
                : "Nothing outstanding"
            }
            tone={resetRows.length > 0 ? "amber" : "blue"}
          />
        ) : null}
      </StatGrid>

      {canReview ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <Panel
            title="Registration requests"
            description="Self-service student registrations wait here until an administrator verifies them."
          >
            <RegistrationRequests initialRegistrations={registrationRows} />
          </Panel>
          <Panel
            title="Password reset requests"
            description="Issue a one-time reset link, then share it with the member privately."
          >
            <PasswordResetRequests initialRequests={resetRows} />
          </Panel>
        </div>
      ) : null}

      {canReview ? (
        <div className="mt-6">
          <Panel
            title="Invite a team member"
            description="Instructors and staff should join through an invitation code. The role is fixed by the invitation, never by the person registering."
          >
            <InviteStaff allowedRoles={inviteRoles} />
          </Panel>
        </div>
      ) : null}

      {allowedRoles.length > 0 ? (
        <div className="mt-6">
          <StaffForm allowedRoles={allowedRoles} />
        </div>
      ) : null}

      <div className="mt-6">
        <Panel
          title="Staff accounts"
          description={`${staff.length} account${staff.length === 1 ? "" : "s"} · ${adminCount} administrator${adminCount === 1 ? "" : "s"}. Super Admin accounts are created only during initial setup.`}
        >
          <DataTable
            caption="Staff accounts"
            rows={staff}
            getRowKey={(person) => person.id}
            empty={
              <EmptyState
                title="No staff accounts yet"
                description="Create an instructor or administrator account, or issue an invitation code."
              />
            }
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (person) => (
                  <span className="font-medium text-slate-900">
                    {person.firstName} {person.lastName}
                  </span>
                ),
              },
              {
                key: "email",
                header: "Email",
                cell: (person) => person.email,
              },
              {
                key: "role",
                header: "Role",
                cell: (person) => formatLabel(person.role),
              },
              {
                key: "employee",
                header: "Employee no.",
                cell: (person) => person.instructor?.employeeCode ?? "—",
              },
              {
                key: "status",
                header: "Status",
                cell: (person) => (
                  <StatusBadge status={person.isActive ? "ACTIVE" : "INACTIVE"} />
                ),
              },
              {
                key: "created",
                header: "Created",
                cell: (person) => (
                  <time dateTime={person.createdAt.toISOString()}>
                    {person.createdAt.toLocaleDateString()}
                  </time>
                ),
              },
              ...(canReview
                ? [
                    {
                      key: "actions",
                      header: "Account",
                      align: "right" as const,
                      cell: (person: (typeof staff)[number]) => (
                        <AccountActions
                          target={{
                            userId: person.id,
                            name: `${person.firstName} ${person.lastName}`,
                            email: person.email,
                            firstName: person.firstName,
                            lastName: person.lastName,
                            isActive: person.isActive,
                            role: person.role,
                            deletedAt: person.deletedAt
                              ? person.deletedAt.toISOString()
                              : null,
                          }}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Panel>
      </div>
    </PageFrame>
  );
}
