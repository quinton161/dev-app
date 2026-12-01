/**
 * The contract's enums, mirrored as plain string objects. The values are the
 * same strings the database stores.
 */

export const UserRole = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  INSTRUCTOR: "INSTRUCTOR",
  STUDENT: "STUDENT",
  ACADEMIC_COORDINATOR: "ACADEMIC_COORDINATOR",
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const CohortStatus = {
  PLANNED: "PLANNED",
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;
export type CohortStatus = (typeof CohortStatus)[keyof typeof CohortStatus];

export const EnrollmentStatus = {
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  WITHDRAWN: "WITHDRAWN",
} as const;
export type EnrollmentStatus =
  (typeof EnrollmentStatus)[keyof typeof EnrollmentStatus];

export const CurriculumType = {
  CRASH_COURSE: "CRASH_COURSE",
  SPECIALISATION: "SPECIALISATION",
} as const;
export type CurriculumType =
  (typeof CurriculumType)[keyof typeof CurriculumType];

export const CurriculumDocumentStatus = {
  UPLOADED: "UPLOADED",
  ANALYZING: "ANALYZING",
  DRAFT_READY: "DRAFT_READY",
  ANALYSIS_FAILED: "ANALYSIS_FAILED",
} as const;
export type CurriculumDocumentStatus =
  (typeof CurriculumDocumentStatus)[keyof typeof CurriculumDocumentStatus];

export const RegistrationStatus = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type RegistrationStatus =
  (typeof RegistrationStatus)[keyof typeof RegistrationStatus];

export const PasswordResetStatus = {
  REQUESTED: "REQUESTED",
  ISSUED: "ISSUED",
  USED: "USED",
  CANCELLED: "CANCELLED",
} as const;
export type PasswordResetStatus =
  (typeof PasswordResetStatus)[keyof typeof PasswordResetStatus];

export const AssignmentKind = {
  ASSIGNMENT: "ASSIGNMENT",
  WEEKLY_TEST: "WEEKLY_TEST",
  PROJECT: "PROJECT",
} as const;
export type AssignmentKind =
  (typeof AssignmentKind)[keyof typeof AssignmentKind];

export const AssignmentStatus = {
  DRAFT: "DRAFT",
  PUBLISHED: "PUBLISHED",
  CLOSED: "CLOSED",
} as const;
export type AssignmentStatus =
  (typeof AssignmentStatus)[keyof typeof AssignmentStatus];

export const SubmissionStatus = {
  SUBMITTED: "SUBMITTED",
  GRADED: "GRADED",
} as const;
export type SubmissionStatus =
  (typeof SubmissionStatus)[keyof typeof SubmissionStatus];

export const LessonStatus = {
  COMPLETED: "COMPLETED",
  PARTIAL: "PARTIAL",
  NOT_COMPLETED: "NOT_COMPLETED",
} as const;
export type LessonStatus = (typeof LessonStatus)[keyof typeof LessonStatus];

export const LessonPlanStatus = {
  UPLOADED: "UPLOADED",
  EXTRACTING: "EXTRACTING",
  REVIEW_READY: "REVIEW_READY",
  FAILED: "FAILED",
  PUBLISHED: "PUBLISHED",
  SUPERSEDED: "SUPERSEDED",
} as const;
export type LessonPlanStatus =
  (typeof LessonPlanStatus)[keyof typeof LessonPlanStatus];

export const AttendanceStatus = {
  PRESENT: "PRESENT",
  ABSENT: "ABSENT",
  LATE: "LATE",
  EXCUSED: "EXCUSED",
} as const;
export type AttendanceStatus =
  (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export const AttendanceSource = {
  CHECK_IN: "CHECK_IN",
  INSTRUCTOR: "INSTRUCTOR",
} as const;
export type AttendanceSource =
  (typeof AttendanceSource)[keyof typeof AttendanceSource];
