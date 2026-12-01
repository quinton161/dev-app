"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type TopicData = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  learningOutcomes: string[];
  archivedAt: string | null;
};

export type ModuleData = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  learningOutcomes: string[];
  archivedAt: string | null;
  topics: TopicData[];
};

export type CurriculumData = {
  id: string;
  code: string;
  name: string;
  type: "CRASH_COURSE" | "SPECIALISATION";
  description: string | null;
  isActive: boolean;
  archivedAt: string | null;
  modules: ModuleData[];
};

export type StudentCurriculumOption = {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  specialisationId: string | null;
  specialisationName: string | null;
};

export default function CurriculumWorkspace({
  curricula,
  students,
  canManage,
}: {
  curricula: CurriculumData[];
  students: StudentCurriculumOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function remove(path: string, successMessage: string) {
    if (!window.confirm("Delete this item? This cannot be undone.")) {
      return;
    }
    setMessage("");
    setIsError(false);
    setIsSaving(true);

    try {
      const response = await fetch(path, { method: "DELETE" });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to delete curriculum item.");
        return;
      }

      setMessage(result.message ?? successMessage);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function mutate(
    event: FormEvent<HTMLFormElement>,
    path: string,
    method: "POST" | "PATCH",
    body: unknown,
    successMessage: string,
    reset?: () => void,
  ) {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsSaving(true);

    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save curriculum changes.");
        return;
      }

      setMessage(result.message ?? successMessage);
      reset?.();
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function send(
    path: string,
    method: "POST" | "PATCH",
    body: unknown,
    successMessage: string,
  ) {
    setMessage("");
    setIsError(false);
    setIsSaving(true);

    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to save curriculum changes.");
        return;
      }

      setMessage(result.message ?? successMessage);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  function archiveModule(curriculumId: string, module: ModuleData) {
    void send(
      `/api/curriculum/${curriculumId}/modules/${module.id}`,
      "PATCH",
      { archived: !module.archivedAt },
      module.archivedAt ? "Module restored." : "Module archived.",
    );
  }

  function archiveTopic(curriculumId: string, moduleId: string, topic: TopicData) {
    void send(
      `/api/curriculum/${curriculumId}/modules/${moduleId}/topics/${topic.id}`,
      "PATCH",
      { archived: !topic.archivedAt },
      topic.archivedAt ? "Topic restored." : "Topic archived.",
    );
  }

  function moveModule(curriculum: CurriculumData, index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= curriculum.modules.length) return;
    const order = curriculum.modules.map((module) => module.id);
    [order[index], order[target]] = [order[target]!, order[index]!];
    void send(
      `/api/curriculum/${curriculum.id}/modules/reorder`,
      "POST",
      { order },
      "Module order saved.",
    );
  }

  function moveTopic(
    curriculum: CurriculumData,
    module: ModuleData,
    index: number,
    direction: -1 | 1,
  ) {
    const target = index + direction;
    if (target < 0 || target >= module.topics.length) return;
    const order = module.topics.map((topic) => topic.id);
    [order[index], order[target]] = [order[target]!, order[index]!];
    void send(
      `/api/curriculum/${curriculum.id}/modules/${module.id}/topics/reorder`,
      "POST",
      { order },
      "Topic order saved.",
    );
  }

  const activeSpecialisations = curricula.filter(
    (curriculum) =>
      curriculum.type === "SPECIALISATION" && curriculum.isActive,
  );
  const hasCrashCourse = curricula.some(
    (curriculum) => curriculum.type === "CRASH_COURSE",
  );
  const inputClass =
    "glass-field px-3 py-2 text-sm";

  return (
    <div className="space-y-8">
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

      {canManage && (
        <section className="glass-panel glass-sheen rounded-3xl p-5 sm:p-6">
          <h2 className="text-xl font-bold title-gradient">
            Create a curriculum track
          </h2>
          <p className="mb-5 mt-2 text-sm text-slate-600">
            The Crash Course is shared by all students and uses Modules 1–3.
            Specialisation tracks begin at Module 4.
          </p>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              const form = event.currentTarget;
              const data = new FormData(form);
              void mutate(
                event,
                "/api/curriculum",
                "POST",
                {
                  code: data.get("code"),
                  name: data.get("name"),
                  type: data.get("type"),
                  description: data.get("description"),
                },
                "Curriculum created.",
                () => form.reset(),
              );
            }}
          >
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Track type
              <select
                name="type"
                className={inputClass}
                defaultValue={hasCrashCourse ? "SPECIALISATION" : "CRASH_COURSE"}
              >
                {!hasCrashCourse && (
                  <option value="CRASH_COURSE">Shared Crash Course</option>
                )}
                <option value="SPECIALISATION">Specialisation</option>
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Track code
              <input
                name="code"
                className={inputClass}
                placeholder="CRASH-COURSE or SOFTWARE-DEV"
                required
                minLength={2}
                maxLength={30}
                pattern="[A-Za-z0-9-]+"
              />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Track name
              <input
                name="name"
                className={inputClass}
                placeholder="Crash Course or Software Development"
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
              Description (optional)
              <textarea
                name="description"
                className={inputClass}
                rows={2}
                maxLength={1000}
              />
            </label>
            <button
              type="submit"
              disabled={isSaving}
              className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed w-fit px-5 py-2.5 text-sm disabled:opacity-50"
            >
              Create track
            </button>
          </form>
        </section>
      )}

      {canManage && students.length > 0 && (
        <section className="glass-panel glass-sheen overflow-hidden rounded-3xl">
          <header className="border-b border-white/55 px-5 py-4 sm:px-6">
            <h2 className="text-xl font-bold title-gradient">
              Student specialisation choices
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              All students participate in the Crash Course. Assign one
              specialisation for each student who will continue beyond Module 3.
            </p>
          </header>
          {activeSpecialisations.length === 0 ? (
            <p className="p-6 text-sm text-slate-600">
              Create an active specialisation track before assigning students.
            </p>
          ) : (
            <div className="divide-y divide-white/50">
              {students.map((student) => (
                <form
                  key={student.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end"
                  onSubmit={(event) => {
                    const form = event.currentTarget;
                    const selected = new FormData(form).get("specialisationId");
                    void mutate(
                      event,
                      `/api/students/${student.id}/specialisation`,
                      "PATCH",
                      {
                        specialisationId:
                          typeof selected === "string" && selected
                            ? selected
                            : null,
                      },
                      "Student specialisation updated.",
                    );
                  }}
                >
                  <div className="flex-1">
                    <p className="font-semibold text-slate-900">
                      {student.studentCode} - {student.firstName}{" "}
                      {student.lastName}
                    </p>
                    <label className="mt-2 block text-sm text-slate-700">
                      Specialisation
                      <select
                        name="specialisationId"
                        defaultValue={student.specialisationId ?? ""}
                        className={`${inputClass} mt-1`}
                      >
                        <option value="">Not assigned</option>
                        {activeSpecialisations.map((track) => (
                          <option key={track.id} value={track.id}>
                            {track.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
                  >
                    Save choice
                  </button>
                </form>
              ))}
            </div>
          )}
        </section>
      )}

      {curricula.length === 0 ? (
        <section className="glass-tile rounded-3xl border-dashed p-8 text-center text-slate-600">
          {canManage
            ? "No curriculum tracks yet. Create the shared Crash Course first."
            : "No curriculum content is available yet."}
        </section>
      ) : (
        curricula.map((curriculum) => (
          <section
            key={curriculum.id}
            className="glass-panel glass-sheen overflow-hidden rounded-3xl"
          >
            <header className="border-b border-white/55 px-5 py-4 sm:px-6">
              {canManage ? (
                <form
                  className="grid gap-3 md:grid-cols-[1fr_2fr_auto]"
                  onSubmit={(event) => {
                    const form = event.currentTarget;
                    const data = new FormData(form);
                    void mutate(
                      event,
                      `/api/curriculum/${curriculum.id}`,
                      "PATCH",
                      {
                        code: data.get("code"),
                        name: data.get("name"),
                        description: data.get("description"),
                      },
                      "Curriculum updated.",
                    );
                  }}
                >
                  <label className="text-xs font-medium text-slate-600">
                    Track code
                    <input
                      name="code"
                      className={`${inputClass} mt-1`}
                      defaultValue={curriculum.code}
                      required
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Track name
                    <input
                      name="name"
                      className={`${inputClass} mt-1`}
                      defaultValue={curriculum.name}
                      required
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="self-end rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <label className="text-xs font-medium text-slate-600 md:col-span-3">
                    Description
                    <textarea
                      name="description"
                      className={`${inputClass} mt-1`}
                      rows={2}
                      defaultValue={curriculum.description ?? ""}
                    />
                  </label>
                </form>
              ) : (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                    {curriculum.type === "CRASH_COURSE"
                      ? "Shared Crash Course"
                      : "Your Specialisation"}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold title-gradient">
                    {curriculum.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {curriculum.code}
                  </p>
                  {curriculum.description && (
                    <p className="mt-3 text-sm text-slate-600">
                      {curriculum.description}
                    </p>
                  )}
                </>
              )}
              {canManage && curriculum.description && (
                <p className="sr-only">{curriculum.description}</p>
              )}
              {canManage && curriculum.type === "SPECIALISATION" && (
                <form
                  className="mt-4"
                  onSubmit={(event) =>
                    void mutate(
                      event,
                      `/api/curriculum/${curriculum.id}`,
                      "PATCH",
                      { isActive: !curriculum.isActive },
                      curriculum.isActive
                        ? "Specialisation deactivated."
                        : "Specialisation reactivated.",
                    )
                  }
                >
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed px-4 py-2 text-sm disabled:opacity-50"
                  >
                    {curriculum.isActive
                      ? "Deactivate specialisation"
                      : "Reactivate specialisation"}
                  </button>
                </form>
              )}
              {canManage && !curriculum.isActive && (
                <p className="mt-3 text-sm font-medium text-red-700">
                  This track is inactive.
                </p>
              )}
            </header>

            <div className="space-y-6 p-6">
              {canManage ? (
                <section
                  aria-label={`Structure controls for ${curriculum.name}`}
                  className="glass-tile rounded-2xl p-5"
                >
                  <h3 className="text-sm font-bold text-slate-900">
                    Structure controls
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Reorder the learning sequence, archive content you want to
                    keep, or delete entries nothing points at yet. Deleting a
                    module or topic that already has lessons or assignments is
                    refused, so academic records are never cascaded away.
                  </p>
                  <ul className="mt-4 space-y-3">
                    {curriculum.modules.map((module, moduleIndex) => (
                      <li
                        key={`structure-${module.id}`}
                        className="glass-inset rounded-2xl p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            Module {module.number}: {module.title}
                            {module.archivedAt ? (
                              <span className="glass-chip ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                                Archived
                              </span>
                            ) : null}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => moveModule(curriculum, moduleIndex, -1)}
                              disabled={isSaving || moduleIndex === 0}
                              className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-xl px-2 py-1 disabled:opacity-40"
                              aria-label={`Move ${module.title} earlier`}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => moveModule(curriculum, moduleIndex, 1)}
                              disabled={
                                isSaving ||
                                moduleIndex === curriculum.modules.length - 1
                              }
                              className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-xl px-2 py-1 disabled:opacity-40"
                              aria-label={`Move ${module.title} later`}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => archiveModule(curriculum.id, module)}
                              disabled={isSaving}
                              className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-xl px-2 py-1 disabled:opacity-40"
                            >
                              {module.archivedAt ? "Restore" : "Archive"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void remove(
                                  `/api/curriculum/${curriculum.id}/modules/${module.id}`,
                                  "Module deleted.",
                                )
                              }
                              disabled={isSaving}
                              className="rounded border border-rose-200 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {module.topics.length > 0 ? (
                          <ul className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3">
                            {module.topics.map((topic, topicIndex) => (
                              <li
                                key={`structure-${topic.id}`}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                              >
                                <span>
                                  {module.number}.{topic.number} {topic.title}
                                  {topic.archivedAt ? (
                                    <span className="glass-chip ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                                      Archived
                                    </span>
                                  ) : null}
                                </span>
                                <span className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      moveTopic(curriculum, module, topicIndex, -1)
                                    }
                                    disabled={isSaving || topicIndex === 0}
                                    className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-lg px-1.5 py-0.5 disabled:opacity-40"
                                    aria-label={`Move ${topic.title} earlier`}
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      moveTopic(curriculum, module, topicIndex, 1)
                                    }
                                    disabled={
                                      isSaving ||
                                      topicIndex === module.topics.length - 1
                                    }
                                    className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-lg px-1.5 py-0.5 disabled:opacity-40"
                                    aria-label={`Move ${topic.title} later`}
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      archiveTopic(curriculum.id, module.id, topic)
                                    }
                                    disabled={isSaving}
                                    className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed rounded-lg px-1.5 py-0.5 disabled:opacity-40"
                                  >
                                    {topic.archivedAt ? "Restore" : "Archive"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void remove(
                                        `/api/curriculum/${curriculum.id}/modules/${module.id}/topics/${topic.id}`,
                                        "Topic deleted.",
                                      )
                                    }
                                    disabled={isSaving}
                                    className="rounded border border-rose-200 px-1.5 py-0.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                                  >
                                    Delete
                                  </button>
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {curriculum.modules.map((module) => (
                <article
                  key={module.id}
                  className="glass-tile rounded-2xl p-5"
                >
                  {canManage ? (
                    <form
                      className="grid gap-3 md:grid-cols-[100px_1fr_auto]"
                      onSubmit={(event) => {
                        const form = event.currentTarget;
                        const data = new FormData(form);
                        void mutate(
                          event,
                          `/api/curriculum/${curriculum.id}/modules/${module.id}`,
                          "PATCH",
                          {
                            number: Number(data.get("number")),
                            title: data.get("title"),
                            description: data.get("description"),
                            learningOutcomes: splitLines(
                              String(data.get("learningOutcomes") ?? ""),
                            ),
                          },
                          "Module updated.",
                        );
                      }}
                    >
                      <label className="text-xs font-medium text-slate-600">
                        Module #
                        <input
                          name="number"
                          type="number"
                          className={`${inputClass} mt-1`}
                          defaultValue={module.number}
                          min={curriculum.type === "CRASH_COURSE" ? 1 : 4}
                          max={curriculum.type === "CRASH_COURSE" ? 3 : 100}
                          required
                        />
                      </label>
                      <label className="text-xs font-medium text-slate-600">
                        Module title
                        <input
                          name="title"
                          className={`${inputClass} mt-1`}
                          defaultValue={module.title}
                          required
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="self-end rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
                      >
                        Save
                      </button>
                      <label className="text-xs font-medium text-slate-600 md:col-span-3">
                        Description
                        <textarea
                          name="description"
                          className={`${inputClass} mt-1`}
                          rows={2}
                          defaultValue={module.description ?? ""}
                        />
                      </label>
                      <label className="text-xs font-medium text-slate-600 md:col-span-3">
                        Module learning outcomes (one per line)
                        <textarea
                          name="learningOutcomes"
                          className={`${inputClass} mt-1`}
                          rows={3}
                          defaultValue={module.learningOutcomes.join("\n")}
                        />
                      </label>
                    </form>
                  ) : (
                    <>
                      <h3 className="font-bold text-slate-900">
                        Module {module.number}: {module.title}
                      </h3>
                      {module.description && (
                        <p className="mt-2 text-sm text-slate-600">
                          {module.description}
                        </p>
                      )}
                      <OutcomeList outcomes={module.learningOutcomes} />
                    </>
                  )}

                  <div className="mt-5 space-y-3 border-l-2 border-slate-100 pl-4">
                    {module.topics.map((topic) => (
                      <div
                        key={topic.id}
                        className="glass-inset rounded-xl p-4"
                      >
                        {canManage ? (
                          <form
                            className="grid gap-3 md:grid-cols-[100px_1fr_auto]"
                            onSubmit={(event) => {
                              const form = event.currentTarget;
                              const data = new FormData(form);
                              void mutate(
                                event,
                                `/api/curriculum/${curriculum.id}/modules/${module.id}/topics/${topic.id}`,
                                "PATCH",
                                {
                                  number: Number(data.get("number")),
                                  title: data.get("title"),
                                  description: data.get("description"),
                                  learningOutcomes: splitLines(
                                    String(data.get("learningOutcomes") ?? ""),
                                  ),
                                },
                                "Topic updated.",
                              );
                            }}
                          >
                            <label className="text-xs font-medium text-slate-600">
                              Topic #
                              <input
                                name="number"
                                type="number"
                                className={`${inputClass} mt-1`}
                                defaultValue={topic.number}
                                min={1}
                                required
                              />
                            </label>
                            <label className="text-xs font-medium text-slate-600">
                              Topic title
                              <input
                                name="title"
                                className={`${inputClass} mt-1`}
                                defaultValue={topic.title}
                                required
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={isSaving}
                              className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed self-end px-4 py-2 text-sm disabled:opacity-50"
                            >
                              Save
                            </button>
                            <label className="text-xs font-medium text-slate-600 md:col-span-3">
                              Description
                              <textarea
                                name="description"
                                className={`${inputClass} mt-1`}
                                rows={2}
                                defaultValue={topic.description ?? ""}
                              />
                            </label>
                            <label className="text-xs font-medium text-slate-600 md:col-span-3">
                              Topic learning outcomes (one per line)
                              <textarea
                                name="learningOutcomes"
                                className={`${inputClass} mt-1`}
                                rows={2}
                                defaultValue={topic.learningOutcomes.join("\n")}
                              />
                            </label>
                          </form>
                        ) : (
                          <>
                            <h4 className="font-semibold text-slate-900">
                              {module.number}.{topic.number} {topic.title}
                            </h4>
                            {topic.description && (
                              <p className="mt-1 text-sm text-slate-600">
                                {topic.description}
                              </p>
                            )}
                            <OutcomeList outcomes={topic.learningOutcomes} />
                          </>
                        )}
                      </div>
                    ))}
                    {canManage && curriculum.isActive && (
                      <form
                        className="grid gap-3 rounded-2xl border border-dashed border-white/80 bg-white/25 p-4 backdrop-blur-sm md:grid-cols-[100px_1fr_auto]"
                        onSubmit={(event) => {
                          const form = event.currentTarget;
                          const data = new FormData(form);
                          void mutate(
                            event,
                            `/api/curriculum/${curriculum.id}/modules/${module.id}/topics`,
                            "POST",
                            {
                              number: Number(data.get("number")),
                              title: data.get("title"),
                              description: data.get("description"),
                              learningOutcomes: splitLines(
                                String(data.get("learningOutcomes") ?? ""),
                              ),
                            },
                            "Topic added.",
                            () => form.reset(),
                          );
                        }}
                      >
                        <label className="text-xs font-medium text-slate-600">
                          Topic #
                          <input
                            name="number"
                            type="number"
                            className={`${inputClass} mt-1`}
                            min={1}
                            required
                          />
                        </label>
                        <label className="text-xs font-medium text-slate-600">
                          New topic
                          <input
                            name="title"
                            className={`${inputClass} mt-1`}
                            required
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={isSaving}
                          className="self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                        >
                          Add topic
                        </button>
                        <label className="text-xs font-medium text-slate-600 md:col-span-3">
                          Description
                          <textarea
                            name="description"
                            className={`${inputClass} mt-1`}
                            rows={2}
                          />
                        </label>
                        <label className="text-xs font-medium text-slate-600 md:col-span-3">
                          Learning outcomes (one per line)
                          <textarea
                            name="learningOutcomes"
                            className={`${inputClass} mt-1`}
                            rows={2}
                          />
                        </label>
                      </form>
                    )}
                  </div>
                </article>
              ))}
              {canManage && curriculum.isActive && (
                <form
                  className="grid gap-3 rounded-lg border border-dashed border-blue-300 p-5 md:grid-cols-[100px_1fr_auto]"
                  onSubmit={(event) => {
                    const form = event.currentTarget;
                    const data = new FormData(form);
                    void mutate(
                      event,
                      `/api/curriculum/${curriculum.id}/modules`,
                      "POST",
                      {
                        number: Number(data.get("number")),
                        title: data.get("title"),
                        description: data.get("description"),
                        learningOutcomes: splitLines(
                          String(data.get("learningOutcomes") ?? ""),
                        ),
                      },
                      "Module added.",
                      () => form.reset(),
                    );
                  }}
                >
                  <label className="text-xs font-medium text-slate-600">
                    Module #
                    <input
                      name="number"
                      type="number"
                      className={`${inputClass} mt-1`}
                      min={curriculum.type === "CRASH_COURSE" ? 1 : 4}
                      max={curriculum.type === "CRASH_COURSE" ? 3 : 100}
                      required
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    New module
                    <input
                      name="title"
                      className={`${inputClass} mt-1`}
                      required
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed self-end px-4 py-2 text-sm disabled:opacity-50"
                  >
                    Add module
                  </button>
                  <label className="text-xs font-medium text-slate-600 md:col-span-3">
                    Description
                    <textarea
                      name="description"
                      className={`${inputClass} mt-1`}
                      rows={2}
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-600 md:col-span-3">
                    Learning outcomes (one per line)
                    <textarea
                      name="learningOutcomes"
                      className={`${inputClass} mt-1`}
                      rows={2}
                    />
                  </label>
                </form>
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function splitLines(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function OutcomeList({ outcomes }: { outcomes: string[] }) {
  if (outcomes.length === 0) {
    return null;
  }

  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Learning outcomes
      </p>
      <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-700">
        {outcomes.map((outcome, index) => (
          <li key={`${index}-${outcome}`}>{outcome}</li>
        ))}
      </ul>
    </div>
  );
}
