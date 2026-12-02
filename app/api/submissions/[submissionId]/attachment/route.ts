import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { isAcademicStaff, canActOnCohort } from "@/src/lib/instructor-access";
import { getSubmissionUploadDirectory } from "@/src/lib/submission-storage";
import { activeHubId } from "@/src/lib/hub-access";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ submissionId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const { submissionId } = await params;

  try {
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: {
        attachmentName: true,
        attachmentKey: true,
        attachmentMime: true,
        student: { select: { userId: true } },
        assignment: { select: { cohortId: true } },
      },
    });

    if (!submission?.attachmentKey) {
      return NextResponse.json(
        { message: "No attachment was uploaded for this submission." },
        { status: 404 },
      );
    }

    const isOwner = submission.student.userId === session.user.id;
    const isStaff = isAcademicStaff(session.user.role);
    const staffAllowed =
      isStaff &&
      (await canActOnCohort(
        session.user.role,
        session.user.id,
        submission.assignment.cohortId,
        await activeHubId(session),
      ));

    if (!isOwner && !staffAllowed) {
      return NextResponse.json(
        { message: "You cannot download this attachment." },
        { status: 403 },
      );
    }

    const filePath = path.join(
      getSubmissionUploadDirectory(),
      path.basename(submission.attachmentKey),
    );
    const bytes = await readFile(filePath);
    const safeName = encodeURIComponent(
      submission.attachmentName ?? "submission",
    );

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": submission.attachmentMime ?? "application/octet-stream",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${safeName}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Submission attachment download error:", error);
    return NextResponse.json(
      { message: "Unable to download the attachment." },
      { status: 500 },
    );
  }
}
