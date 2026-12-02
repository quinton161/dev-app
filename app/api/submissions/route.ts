import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  MAX_SUBMISSION_FILE_BYTES,
  inspectSubmissionFile,
  removeSubmissionFile,
  storeSubmissionFile,
} from "@/src/lib/submission-storage";
import { notifySubmissionReceived } from "@/src/lib/notifications";

const repoUrlSchema = z.string().trim().url().max(500);

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (session.user.role !== UserRole.STUDENT) {
    return NextResponse.json(
      { message: "Only students can submit coursework." },
      { status: 403 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "Invalid submission body." },
      { status: 400 },
    );
  }

  const assignmentId = String(form.get("assignmentId") ?? "").trim();
  const repoUrlValue = String(form.get("repoUrl") ?? "").trim();
  const contentValue = String(form.get("content") ?? "").trim();
  const fileValue = form.get("file");
  const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

  if (!assignmentId) {
    return NextResponse.json(
      { message: "Choose the assessment you are submitting." },
      { status: 400 },
    );
  }

  if (contentValue.length > 4000) {
    return NextResponse.json(
      { message: "Submission notes cannot exceed 4000 characters." },
      { status: 400 },
    );
  }

  if (repoUrlValue) {
    const parsed = repoUrlSchema.safeParse(repoUrlValue);
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Enter a valid repository or project URL." },
        { status: 400 },
      );
    }
  }

  if (!repoUrlValue && !contentValue && !file) {
    return NextResponse.json(
      {
        message:
          "Attach a file, add a repository link or write submission notes before handing in.",
      },
      { status: 400 },
    );
  }

  let inspected: { extension: string; mimeType: string } | null = null;
  let fileBytes: Uint8Array | null = null;

  if (file) {
    if (file.size > MAX_SUBMISSION_FILE_BYTES) {
      return NextResponse.json(
        { message: "Attachments must be 15 MB or smaller." },
        { status: 400 },
      );
    }

    fileBytes = new Uint8Array(await file.arrayBuffer());
    inspected = inspectSubmissionFile(file.name, fileBytes);
    if (!inspected) {
      return NextResponse.json(
        {
          message:
            "Unsupported attachment. Upload a PDF, DOCX, ZIP, PNG, JPG or TXT file.",
        },
        { status: 400 },
      );
    }
  }

  let storedKey: string | null = null;

  try {
    const student = await prisma.student.findUnique({
      where: { userId: session.user.id },
      select: { id: true },
    });

    if (!student) {
      return NextResponse.json(
        { message: "Your student profile is not linked yet." },
        { status: 404 },
      );
    }

    const assignment = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        status: "PUBLISHED",
        cohort: {
          hubId: session.user.hubId,
          enrollments: {
            some: { status: "ACTIVE", studentId: student.id },
          },
        },
      },
      select: {
        id: true,
        title: true,
        dueAt: true,
        cohortId: true,
      },
    });

    if (!assignment) {
      return NextResponse.json(
        {
          message:
            "This assessment is not open to you. It may belong to another cohort or still be a draft.",
        },
        { status: 404 },
      );
    }

    const existing = await prisma.submission.findUnique({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: student.id,
        },
      },
      select: {
        id: true,
        attachmentKey: true,
        grade: { select: { id: true } },
      },
    });

    if (existing?.grade) {
      return NextResponse.json(
        {
          message:
            "This assessment has already been marked, so it can no longer be changed.",
        },
        { status: 409 },
      );
    }

    if (file && inspected && fileBytes) {
      const stored = await storeSubmissionFile(inspected.extension, fileBytes);
      storedKey = stored.storageKey;
    }

    const submittedAt = new Date();
    const late = submittedAt.getTime() > assignment.dueAt.getTime();

    const data = {
      status: "SUBMITTED" as const,
      repoUrl: repoUrlValue || null,
      content: contentValue || null,
      submittedAt,
      ...(storedKey && inspected && file
        ? {
            attachmentName: file.name.slice(0, 200),
            attachmentKey: storedKey,
            attachmentMime: inspected.mimeType,
            attachmentSize: file.size,
          }
        : {}),
    };

    const submission = await prisma.submission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: student.id,
        },
      },
      create: {
        assignmentId,
        studentId: student.id,
        ...data,
      },
      update: data,
      select: { id: true, submittedAt: true },
    });

    if (storedKey && existing?.attachmentKey) {
      await removeSubmissionFile(existing.attachmentKey);
    }

    await notifySubmissionReceived(submission.id);

    return NextResponse.json(
      {
        message: late
          ? `“${assignment.title}” was submitted late. Your instructor will see the hand-in time.`
          : `“${assignment.title}” submitted successfully.`,
        submissionId: submission.id,
      },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    if (storedKey) {
      await removeSubmissionFile(storedKey);
    }
    console.error("Submission error:", error);
    return NextResponse.json(
      { message: "Unable to save your submission." },
      { status: 500 },
    );
  }
}
