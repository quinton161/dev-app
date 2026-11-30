import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_SUBMISSION_FILE_BYTES = 15 * 1024 * 1024;

const DEFAULT_UPLOAD_DIRECTORY = path.join(
  process.cwd(),
  "private-data",
  "submissions",
);

type SubmissionFileKind = {
  mimeType: string;
  isValid: (bytes: Uint8Array) => boolean;
};

const zipSignature = (bytes: Uint8Array) =>
  bytes[0] === 0x50 && bytes[1] === 0x4b;

const submissionFileKinds: Record<string, SubmissionFileKind> = {
  ".pdf": {
    mimeType: "application/pdf",
    isValid: (bytes) =>
      Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-",
  },
  ".docx": {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    isValid: zipSignature,
  },
  ".zip": {
    mimeType: "application/zip",
    isValid: zipSignature,
  },
  ".png": {
    mimeType: "image/png",
    isValid: (bytes) =>
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47,
  },
  ".jpg": {
    mimeType: "image/jpeg",
    isValid: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  },
  ".jpeg": {
    mimeType: "image/jpeg",
    isValid: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  },
  ".txt": {
    mimeType: "text/plain",
    isValid: () => true,
  },
};

export function getSubmissionUploadDirectory() {
  const configuredDirectory = process.env.SUBMISSION_UPLOAD_DIR?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/ configuredDirectory || DEFAULT_UPLOAD_DIRECTORY,
  );
}

export function inspectSubmissionFile(fileName: string, bytes: Uint8Array) {
  const extension = path.extname(fileName).toLowerCase();
  const kind = submissionFileKinds[extension];

  if (!kind || bytes.byteLength === 0 || !kind.isValid(bytes)) {
    return null;
  }

  return { extension, mimeType: kind.mimeType };
}

export async function storeSubmissionFile(
  extension: string,
  bytes: Uint8Array,
) {
  const directory = getSubmissionUploadDirectory();
  const storageKey = `${randomUUID()}${extension}`;
  const filePath = path.join(/*turbopackIgnore: true*/ directory, storageKey);

  await mkdir(directory, { recursive: true });
  try {
    await writeFile(filePath, bytes, { flag: "wx" });
  } catch (error) {
    await unlink(filePath).catch((cleanupError: unknown) => {
      console.error("Unable to remove incomplete submission upload:", cleanupError);
    });
    throw error;
  }

  return { storageKey, filePath };
}

export async function removeSubmissionFile(storageKey: string) {
  const filePath = path.join(
    getSubmissionUploadDirectory(),
    path.basename(storageKey),
  );
  await unlink(filePath).catch((error: unknown) => {
    console.error("Unable to remove submission attachment:", error);
  });
}
