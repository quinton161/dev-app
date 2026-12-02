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
              className="glass-field px-4 py-3 disabled:cursor-not-allowed disabled:bg-white/40"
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
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] px-5 py-3 font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95)] transition hover:brightness-[1.06] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Enrolling..." : "Enroll student"}
          </button>
        </form>
      )}

      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`rounded-2xl border p-3 text-sm backdrop-blur-md ${
            isError
              ? "border-rose-200/70 bg-rose-50/70 text-rose-700"
              : "border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}

      {enrollments.length === 0 ? (
        <p className="glass-tile rounded-2xl p-5 text-sm text-slate-600">
          No students are currently enrolled in this cohort.
        </p>
      ) : (
        <div className="uhms-scroll -mx-5 overflow-x-auto sm:-mx-6">
          <table className="uhms-table min-w-[40rem]">
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Email</th>
                <th scope="col">Enrolled</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {enrollments.map((enrollment) => (
                <tr key={enrollment.studentId}>
                  <td>
                    <Link
                      href={`/dashboard/students/${enrollment.studentId}`}
                      className="font-semibold text-uhms-blue underline-offset-4 hover:underline"
                    >
                      {enrollment.studentCode} - {enrollment.firstName}{" "}
                      {enrollment.lastName}
                    </Link>
                  </td>
                  <td>{enrollment.email}</td>
                  <td className="whitespace-nowrap">
                    {new Date(enrollment.enrolledAt).toLocaleDateString()}
                  </td>
                  <td>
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
                          className="press-soft rounded-xl border border-emerald-300/60 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-500/18"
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
                          className="press-soft rounded-xl border border-rose-300/60 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-500/18"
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
