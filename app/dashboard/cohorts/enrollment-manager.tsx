"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EnrollmentStatus } from "@/src/generated/prisma/enums";

export type CohortStudentOption = {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
};

export type CohortEnrollmentRow = {
  studentId: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  email: string;
  status: EnrollmentStatus;
  enrolledAt: string;
};

export default function EnrollmentManager({
  cohortId,
  students,
  enrollments,
  canManage,
}: {
  cohortId: string;
  students: CohortStudentOption[];
  enrollments: CohortEnrollmentRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [studentId, setStudentId] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function updateEnrollment(
    targetStudentId: string,
    status: EnrollmentStatus,
  ) {
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(
        `/api/cohorts/${cohortId}/enrollments/${targetStudentId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update enrollment.");
        return;
      }

      setMessage(result.message ?? "Enrollment updated.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    }
  }

  async function handleEnroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) {
      setIsError(true);
      setMessage("Choose a student to enroll.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/cohorts/${cohortId}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to enroll the student.");
        return;
      }

      setStudentId("");
      setMessage(result.message ?? "Student enrolled.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <form
          onSubmit={handleEnroll}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="student-to-enroll"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Enroll an active student
            </label>
            <select
              id="student-to-enroll"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              disabled={students.length === 0 || isSubmitting}
            >
              <option value="">Choose a student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.studentCode} - {student.firstName} {student.lastName}
                </option>
              ))}
            </select>
            {students.length === 0 && (
              <p className="mt-2 text-xs text-slate-500">
                No eligible students are available to add.
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={!studentId || isSubmitting}
            className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Enrolling..." : "Enroll student"}
          </button>
        </form>
      )}

      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`rounded-lg p-3 text-sm ${
            isError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
          }`}
        >
          {message}
        </p>
      )}

      {enrollments.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">
          No students are currently enrolled in this cohort.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Student
                </th>
                <th scope="col" className="px-4 py-3">
                  Email
                </th>
                <th scope="col" className="px-4 py-3">
                  Enrolled
                </th>
                <th scope="col" className="px-4 py-3">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {enrollments.map((enrollment) => (
                <tr
                  key={enrollment.studentId}
                  className="border-t border-slate-100"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/dashboard/students/${enrollment.studentId}`}
                      className="font-semibold text-blue-700 hover:text-blue-900"
                    >
                      {enrollment.studentCode} - {enrollment.firstName}{" "}
                      {enrollment.lastName}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{enrollment.email}</td>
                  <td className="px-4 py-3">
                    {new Date(enrollment.enrolledAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void updateEnrollment(
                              enrollment.studentId,
                              EnrollmentStatus.COMPLETED,
                            )
                          }
                          className="rounded border border-green-300 px-2 py-1 text-xs font-medium text-green-800 hover:bg-green-50"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateEnrollment(
                              enrollment.studentId,
                              EnrollmentStatus.WITHDRAWN,
                            )
                          }
                          className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-800 hover:bg-red-50"
                        >
                          Withdraw
                        </button>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-600">Active</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
