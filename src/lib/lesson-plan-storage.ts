import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_LESSON_PLAN_BYTES = 20 * 1024 * 1024;

const DEFAULT_UPLOAD_DIRECTORY = path.join(
  process.cwd(),
  "private-data",
  "lesson-plans",
);

export function getLessonPlanUploadDirectory() {
  const configuredDirectory = process.env.LESSON_PLAN_UPLOAD_DIR?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ configuredDirectory || DEFAULT_UPLOAD_DIRECTORY,
  );
}

/**
 * Accepts the formats the analyser can read. The stored file name is generated,
 * so the original name never reaches the filesystem.
 */
export function inspectLessonPlan(
  fileName: string,
  bytes: Uint8Array,
): { extension: ".pdf" | ".docx" | ".txt" | ".md"; mimeType: string } | null {
  const extension = path.extname(fileName).toLowerCase();

  if (
    extension === ".pdf" &&
    Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-"
  ) {
    return { extension, mimeType: "application/pdf" };
  }

  if (
    extension === ".docx" &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    Buffer.from(bytes).includes(Buffer.from("[Content_Types].xml")) &&
    (Buffer.from(bytes).includes(Buffer.from("word/document.xml")) ||
      Buffer.from(bytes).includes(Buffer.from("word\\document.xml")))
  ) {
    return {
      extension,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  if (extension === ".txt" || extension === ".md") {
    // Reject binary content that merely carries a text extension.
    if (bytes.includes(0)) {
      return null;
    }

    return {
      extension,
      mimeType: extension === ".md" ? "text/markdown" : "text/plain",
    };
  }

  return null;
}

export async function storeLessonPlan(
  extension: ".pdf" | ".docx" | ".txt" | ".md",
  bytes: Uint8Array,
) {
  const directory = getLessonPlanUploadDirectory();
  const storageKey = `${randomUUID()}${extension}`;
  const filePath = path.join(/*turbopackIgnore: true*/ directory, storageKey);

  await mkdir(directory, { recursive: true });
  try {
    await writeFile(filePath, bytes, { flag: "wx" });
  } catch (error) {
    await unlink(filePath).catch((cleanupError: unknown) => {
      console.error("Unable to remove incomplete lesson plan upload:", cleanupError);
    });
    throw error;
  }

  return { storageKey, filePath };
}

export function resolveLessonPlanPath(storageKey: string) {
  const directory = getLessonPlanUploadDirectory();
  const filePath = path.resolve(directory, storageKey);

  if (path.dirname(filePath) !== directory) {
    throw new Error("Stored lesson plan path is invalid.");
  }

  return filePath;
}
