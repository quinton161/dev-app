import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { studentManagementRoles } from "@/src/lib/student-access";
import { activeHubFilter } from "@/src/lib/hub-access";
import StudentForm from "./student-form";
import AccountActions from "@/src/components/uhms/account-actions";
import { DashboardPageHeader } from "../dashboard-foundations";
import { MetricCard, PageFrame, StatusBadge } from "@/src/components/uhms/primitives";

const registrationRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

export default async function StudentsPage() {
  return StudentsContent();
}

async function StudentsContent() {
  const session = await requireRole(studentManagementRoles);
  const hubFilter = await activeHubFilter(session);
  const students = await prisma.student.findMany({
    where: { user: hubFilter },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      studentCode: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          isActive: true,
          deletedAt: true,
        },
      },
    },
  });
  const activeCount = students.filter((student) => student.user.isActive).length;
  const canRegisterStudents = registrationRoles.includes(session.user.role);
  const canManageAccounts = registrationRoles.includes(session.user.role);

  return (
    <PageFrame>
        <DashboardPageHeader
          title="Student management"
          description="Register and view student accounts for the selected hub."
        />

        <section
          aria-label="Student account statistics"
          className="mb-8 grid gap-5 md:grid-cols-3"
        >
          <MetricCard label="Total students" value={students.length} />
          <MetricCard
            label="Active accounts"
            value={activeCount}
            detail="Currently able to sign in"
          />
          <MetricCard
            label="Inactive accounts"
            value={students.length - activeCount}
          />
        </section>

        {canRegisterStudents && (
          <div className="mb-8">
            <StudentForm />
          </div>
        )}

        <section className="glass-panel glass-sheen overflow-hidden rounded-3xl">
          <header className="border-b border-white/55 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              Registered students
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Student accounts currently in the system.
            </p>
          </header>

          {students.length === 0 ? (
            <p className="p-10 text-center text-slate-600">
              No students registered yet.
            </p>
          ) : (
            <div className="uhms-scroll overflow-x-auto">
              <table className="uhms-table min-w-[48rem]">
                <thead>
                  <tr>
                    <th scope="col">Student number</th>
                    <th scope="col">Student name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Status</th>
                    <th scope="col">Date registered</th>
                    {canManageAccounts ? (
                      <th scope="col" className="text-right">
                        Account
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.id}>
                      <td className="font-medium">
                        <Link
                          href={`/dashboard/students/${student.id}`}
                          className="text-uhms-blue underline-offset-4 hover:underline"
                        >
                          {student.studentCode}
                        </Link>
                        <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                          Open academic folder
                        </span>
                      </td>
                      <td>
                        {student.user.firstName} {student.user.lastName}
                      </td>
                      <td>{student.user.email}</td>
                      <td>
                        <StatusBadge
                          status={student.user.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        <time dateTime={student.createdAt.toISOString()}>
                          {student.createdAt.toLocaleDateString()}
                        </time>
                      </td>
                      {canManageAccounts ? (
                        <td>
                          <AccountActions
                            target={{
                              userId: student.user.id,
                              name: `${student.user.firstName} ${student.user.lastName}`,
                              email: student.user.email,
                              firstName: student.user.firstName,
                              lastName: student.user.lastName,
                              isActive: student.user.isActive,
                              deletedAt: student.user.deletedAt
                                ? student.user.deletedAt.toISOString()
                                : null,
                            }}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
    </PageFrame>
  );
}
