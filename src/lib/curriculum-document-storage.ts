import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_CURRICULUM_DOCUMENT_BYTES = 50 * 1024 * 1024;
const DEFAULT_UPLOAD_DIRECTORY = path.join(
  process.cwd(),
  "private-data",
  "curriculum",
);

export function getCurriculumUploadDirectory() {
  const configuredDirectory = process.env.CURRICULUM_UPLOAD_DIR?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ configuredDirectory || DEFAULT_UPLOAD_DIRECTORY,
  );
}

export function inspectCurriculumDocument(
  fileName: string,
  bytes: Uint8Array,
): { extension: ".pdf" | ".docx"; mimeType: string } | null {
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

  return null;
}

export async function storeCurriculumDocument(
  extension: ".pdf" | ".docx",
  bytes: Uint8Array,
) {
  const directory = getCurriculumUploadDirectory();
  const storageKey = `${randomUUID()}${extension}`;
  const filePath = path.join(/*turbopackIgnore: true*/ directory, storageKey);

  await mkdir(directory, { recursive: true });
  try {
    await writeFile(filePath, bytes, { flag: "wx" });
  } catch (error) {
    await unlink(filePath).catch((cleanupError: unknown) => {
      console.error("Unable to remove incomplete curriculum upload:", cleanupError);
    });
    throw error;
  }

  return { storageKey, filePath };
}
