import { Suspense } from "react";
import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { studentManagementRoles } from "@/src/lib/student-access";
import StudentForm from "./student-form";
import AccountActions from "@/src/components/uhms/account-actions";
import { DashboardLoadingState, DashboardPageHeader } from "../dashboard-foundations";
import { MetricCard, PageFrame } from "@/src/components/uhms/primitives";

const registrationRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

export default async function StudentsPage() {
  return StudentsContent();
}

async function StudentsContent() {
  const session = await requireRole(studentManagementRoles);
  const students = await prisma.student.findMany({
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
          description="Register and view Uncommon Hub student accounts."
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

        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          <header className="border-b border-slate-200 p-6">
            <h2 className="text-xl font-bold text-slate-950">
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-6 py-4">
                      Student number
                    </th>
                    <th scope="col" className="px-6 py-4">
                      Student name
                    </th>
                    <th scope="col" className="px-6 py-4">
                      Email
                    </th>
                    <th scope="col" className="px-6 py-4">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-4">
                      Date registered
                    </th>
                    {canManageAccounts ? (
                      <th scope="col" className="px-6 py-4 text-right">
                        Account
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr
                      key={student.id}
                      className="border-t border-slate-100 text-slate-700"
                    >
                      <td className="px-6 py-4 font-medium text-slate-950">
                        <Link
                          href={`/dashboard/students/${student.id}`}
                          className="text-blue-700 hover:text-blue-900"
                        >
                          {student.studentCode}
                        </Link>
                        <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                          Open academic folder
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {student.user.firstName} {student.user.lastName}
                      </td>
                      <td className="px-6 py-4">{student.user.email}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            student.user.isActive
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {student.user.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <time dateTime={student.createdAt.toISOString()}>
                          {student.createdAt.toLocaleDateString()}
                        </time>
                      </td>
                      {canManageAccounts ? (
                        <td className="px-6 py-4">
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
