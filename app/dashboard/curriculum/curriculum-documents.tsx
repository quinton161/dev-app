"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type CurriculumDocumentRow = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  extractedAt: string | null;
  extractedJson: unknown;
  uploadedBy: {
    firstName: string;
    lastName: string;
    email: string;
  };
};

const maximumSizeBytes = 50 * 1024 * 1024;

export default function CurriculumDocuments({
  documents,
}: {
  documents: CurriculumDocumentRow[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now());
    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("file");

    if (!(fileInput instanceof HTMLInputElement) || !fileInput.files?.[0]) {
      setIsError(true);
      setMessage("Choose a PDF or DOCX Word document to upload.");
      return;
    }

    if (fileInput.files[0].size > maximumSizeBytes) {
      setIsError(true);
      setMessage("The maximum curriculum document size is 50 MB.");
      return;
    }

    setMessage("");
    setIsError(false);
    setIsUploading(true);

    try {
      const response = await fetch("/api/curriculum/documents", {
        method: "POST",
        body: new FormData(form),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to upload the document.");
        return;
      }

      setMessage(result.message ?? "Curriculum document uploaded.");
      form.reset();
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleExtract(documentId: string) {
    setMessage("");
    setIsError(false);
    setExtractingId(documentId);

    try {
      const response = await fetch(
        `/api/curriculum/documents/${documentId}/extract`,
        { method: "POST" },
      );
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to extract the curriculum.");
        return;
      }

      setMessage(result.message ?? "Curriculum extracted successfully.");
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setExtractingId(null);
      router.refresh();
    }
  }

  return (
    <section className="glass-panel glass-sheen mb-8 overflow-hidden rounded-3xl">
      <header className="border-b border-white/55 px-5 py-4 sm:px-6">
        <h2 className="text-xl font-bold title-gradient">
          Source curriculum documents
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload the official PDF or Word document. The original is stored
          privately and remains unchanged. Uploading does not send it to Google;
          AI analysis starts only when you choose it. Readable document text is
          then sent to Gemini to create an editable draft. It is not added to
          the live curriculum; administrator approval and publishing are not
          available yet.
        </p>
      </header>

      <div className="space-y-5 p-6">
        <form
          onSubmit={handleUpload}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="curriculum-document"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Curriculum file (PDF or DOCX, up to 50 MB)
            </label>
            <input
              id="curriculum-document"
              name="file"
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              required
              className="glass-field block w-full px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-xl file:border-0 file:bg-white/70 file:px-3 file:py-2 file:font-semibold file:text-slate-700"
            />
          </div>
          <button
            type="submit"
            disabled={isUploading}
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed px-5 py-3 disabled:opacity-50"
          >
            {isUploading ? "Uploading..." : "Upload source"}
          </button>
        </form>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`rounded-2xl p-3 text-sm backdrop-blur-md ${
              isError ? "border border-rose-200/70 bg-rose-50/70 text-rose-700" : "border border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
            }`}
          >
            {message}
          </p>
        )}

        {documents.length === 0 ? (
          <p className="glass-tile rounded-2xl p-5 text-sm text-slate-600">
            No curriculum documents have been uploaded.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Document
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Uploaded by
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => {
                  const isAnalysisStale =
                    document.status === "ANALYZING" &&
                    currentTime !== null &&
                    currentTime - Date.parse(document.updatedAt) >=
                      10 * 60 * 1_000;

                  return (
                  <tr
                    key={document.id}
                    className="border-t border-slate-100 text-slate-700"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {document.originalName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {(document.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {document.uploadedBy.firstName}{" "}
                      {document.uploadedBy.lastName}
                    </td>
                    <td className="px-4 py-3">
                      <time dateTime={document.createdAt}>
                        {new Date(document.createdAt).toLocaleDateString()}
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          document.status === "DRAFT_READY"
                            ? "bg-blue-100 text-blue-800"
                            : document.status === "ANALYSIS_FAILED"
                              ? "bg-red-100 text-red-800"
                              : document.status === "ANALYZING"
                                ? "bg-violet-100 text-violet-800"
                                : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {document.status === "DRAFT_READY"
                          ? "Draft ready - awaiting review"
                          : document.status === "ANALYSIS_FAILED"
                            ? "Analysis failed - retry available"
                            : document.status === "ANALYZING"
                              ? isAnalysisStale
                                ? "Analysis stalled - retry available"
                                : "Analysis in progress"
                              : "Uploaded - not analyzed"}
                      </span>
                      {document.extractedAt && (
                        <time
                          className="mt-2 block text-xs text-slate-500"
                          dateTime={document.extractedAt}
                        >
                          Draft created{" "}
                          {new Date(document.extractedAt).toLocaleString()}
                        </time>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`/api/curriculum/documents/${document.id}/download`}
                        className="font-semibold text-blue-700 hover:text-blue-900"
                      >
                        Download original
                      </a>
                      {document.status !== "DRAFT_READY" && (
                        <button
                          type="button"
                          disabled={
                            extractingId === document.id ||
                            (document.status === "ANALYZING" &&
                              !isAnalysisStale)
                          }
                          onClick={() => void handleExtract(document.id)}
                          className="mt-2 block text-sm font-semibold text-slate-700 hover:text-slate-900 disabled:opacity-50"
                        >
                          {extractingId === document.id ||
                          (document.status === "ANALYZING" &&
                            !isAnalysisStale)
                            ? "Analyzing..."
                            : document.status === "ANALYSIS_FAILED"
                              ? "Retry analysis"
                              : "Analyze with Gemini"}
                        </button>
                      )}
                      {document.status === "DRAFT_READY" &&
                        document.extractedJson !== null && (
                          <CurriculumDraftEditor
                            key={document.id}
                            documentId={document.id}
                            draft={document.extractedJson}
                          />
                        )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function CurriculumDraftEditor({
  documentId,
  draft,
}: {
  documentId: string;
  draft: unknown;
}) {
  const router = useRouter();
  const [draftText, setDraftText] = useState(
    JSON.stringify(draft, null, 2) ?? "{}",
  );
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    let parsedDraft: unknown;
    try {
      parsedDraft = JSON.parse(draftText);
    } catch {
      setIsError(true);
      setMessage("Draft must be valid JSON before it can be saved.");
      return;
    }

    setMessage("");
    setIsError(false);
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/curriculum/documents/${documentId}/extract`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedDraft),
        },
      );
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save the curriculum draft.");
        return;
      }

      setMessage(result.message ?? "Curriculum draft saved.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <details className="mt-3 max-w-xl">
      <summary className="cursor-pointer text-sm font-semibold text-blue-700 hover:text-blue-900">
        Review curriculum breakdown
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-600">
          This draft is not part of the live curriculum. Administrator approval
          and publishing are not available yet. Review names and numbering
          against the original source.
        </p>
        <CurriculumDraftPreview draftText={draftText} />
        <details className="glass-tile rounded-2xl p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
            Edit draft structure
          </summary>
          <label
            htmlFor={`curriculum-draft-${documentId}`}
            className="mb-2 mt-3 block text-xs font-medium text-slate-700"
          >
            Structured draft (JSON)
          </label>
          <textarea
            id={`curriculum-draft-${documentId}`}
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
            rows={18}
            spellCheck={false}
            className="glass-inset w-full rounded-2xl p-3 font-mono text-xs text-slate-900"
          />
        </details>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSave()}
          className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed px-4 py-2 text-sm disabled:opacity-50"
        >
          {isSaving ? "Saving..." : "Save draft"}
        </button>
        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`text-sm ${isError ? "text-red-700" : "text-green-700"}`}
          >
            {message}
          </p>
        )}
      </div>
    </details>
  );
}

type DraftPreviewItem = { text: string; sourceQuote?: string };

function CurriculumDraftPreview({ draftText }: { draftText: string }) {
  const preview = parseDraftPreview(draftText);
  if (!preview) {
    return (
      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        The draft preview is unavailable while the JSON is incomplete or
        invalid. Correct it in “Edit draft structure” to see the breakdown.
      </p>
    );
  }

  return (
    <div className="glass-tile space-y-4 rounded-2xl p-4">
      <div>
        <h3 className="font-semibold text-slate-900">
          {preview.courseName || "Curriculum outline"}
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Check every item against the original document. Source excerpts are
          shown where the AI found supporting text.
        </p>
      </div>
      {preview.tracks.map((track, trackIndex) => (
        <section
          key={`${track.name}-${trackIndex}`}
          className="glass-inset rounded-2xl p-3"
        >
          <h4 className="font-semibold text-slate-900">{track.name}</h4>
          <p className="text-xs text-slate-600">
            {track.type === "CRASH_COURSE"
              ? "Crash Course - Modules 1-3"
              : track.type === "SPECIALISATION"
                ? "Specialisation - Module 4 onward"
                : track.type}
            {track.description ? ` · ${track.description}` : ""}
          </p>
          {track.sourceQuote && (
            <SourceExcerpt quote={track.sourceQuote} />
          )}
          <div className="mt-3 space-y-3">
            {track.modules.map((module, moduleIndex) => (
              <article
                key={`${module.number}-${module.title}-${moduleIndex}`}
                className="border-l-2 border-blue-200 pl-3"
              >
                <h5 className="text-sm font-semibold text-slate-900">
                  Module {module.number}: {module.title}
                </h5>
                {module.description && (
                  <p className="mt-1 text-xs text-slate-600">
                    {module.description}
                  </p>
                )}
                {module.sourceQuote && (
                  <SourceExcerpt quote={module.sourceQuote} />
                )}
                <DraftPreviewList
                  title="Learning outcomes"
                  items={module.learningOutcomes}
                />
                <div className="mt-2 space-y-2">
                  {module.topics.map((topic, topicIndex) => (
                    <div
                      key={`${topic.number}-${topic.title}-${topicIndex}`}
                      className="glass-inset rounded-xl p-2"
                    >
                      <p className="text-xs font-semibold text-slate-800">
                        Topic {module.number}.{topic.number}: {topic.title}
                      </p>
                      {topic.description && (
                        <p className="mt-1 text-xs text-slate-600">
                          {topic.description}
                        </p>
                      )}
                      {topic.sourceQuote && (
                        <SourceExcerpt quote={topic.sourceQuote} />
                      )}
                      <DraftPreviewList
                        title="Subtopics"
                        items={topic.subtopics}
                      />
                      <DraftPreviewList
                        title="Practical activities"
                        items={topic.practicalActivities}
                      />
                      <DraftPreviewList
                        title="Assessments"
                        items={topic.assessments}
                      />
                      <DraftPreviewList
                        title="Learning outcomes"
                        items={topic.learningOutcomes}
                      />
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DraftPreviewList({
  title,
  items,
}: {
  title: string;
  items: DraftPreviewItem[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </p>
      <ul className="mt-1 space-y-1">
        {items.map((item, index) => (
          <li
            key={`${item.text}-${index}`}
            className="text-xs text-slate-700"
          >
            {item.text}
            {item.sourceQuote && <SourceExcerpt quote={item.sourceQuote} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceExcerpt({ quote }: { quote: string }) {
  return (
    <details className="mt-1 text-[11px] text-slate-500">
      <summary className="cursor-pointer">Source excerpt</summary>
      <p className="mt-1 border-l-2 border-white/70 pl-2">{quote}</p>
    </details>
  );
}

function parseDraftPreview(draftText: string) {
  let value: unknown;
  try {
    value = JSON.parse(draftText);
  } catch {
    return null;
  }

  if (!isRecord(value) || !Array.isArray(value.tracks)) {
    return null;
  }

  const tracks = value.tracks.flatMap((track) => {
    if (
      !isRecord(track) ||
      typeof track.name !== "string" ||
      typeof track.type !== "string" ||
      !Array.isArray(track.modules)
    ) {
      return [];
    }

    const modules = track.modules.flatMap((module) => {
      if (!isRecord(module) || typeof module.title !== "string") {
        return [];
      }

      const topics = Array.isArray(module.topics)
        ? module.topics.flatMap((topic) => {
            if (!isRecord(topic) || typeof topic.title !== "string") {
              return [];
            }
            return [
              {
                number: displayNumber(topic.number),
                title: topic.title,
                description: optionalString(topic.description),
                sourceQuote: optionalString(topic.sourceQuote) ?? undefined,
                subtopics: previewItems(topic.subtopics),
                practicalActivities: previewItems(topic.practicalActivities),
                assessments: previewItems(topic.assessments),
                learningOutcomes: previewItems(topic.learningOutcomes),
              },
            ];
          })
        : [];

      return [
        {
          number: displayNumber(module.number),
          title: module.title,
          description: optionalString(module.description),
          sourceQuote: optionalString(module.sourceQuote) ?? undefined,
          learningOutcomes: previewItems(module.learningOutcomes),
          topics,
        },
      ];
    });

    return [
      {
        name: track.name,
        type: track.type,
        description: optionalString(track.description),
        sourceQuote: optionalString(track.sourceQuote) ?? undefined,
        modules,
      },
    ];
  });

  return {
    courseName: optionalString(value.courseName),
    tracks,
  };
}

function previewItems(value: unknown): DraftPreviewItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (typeof item === "string") {
      return [{ text: item }];
    }
    if (!isRecord(item) || typeof item.text !== "string") {
      return [];
    }
    return [
      {
        text: item.text,
        sourceQuote: optionalString(item.sourceQuote) ?? undefined,
      },
    ];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function displayNumber(value: unknown) {
  return typeof value === "number" || typeof value === "string"
    ? String(value)
    : "?";
}

function optionalString(value: unknown) {
  return typeof value === "string" ? value : null;
}