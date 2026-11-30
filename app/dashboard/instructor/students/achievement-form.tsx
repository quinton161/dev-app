"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Award, Plus } from "lucide-react";
import { Button, Field, buttonClass, inputClass } from "@/src/components/uhms/primitives";
import { Modal } from "@/src/components/uhms/modal";
import { cn } from "@/src/components/uhms/cn";

export default function AchievementForm({
  students,
}: {
  students: { id: string; name: string; studentCode: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/achievements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: data.get("studentId"),
          title: data.get("title"),
          description: String(data.get("description") ?? "").trim() || undefined,
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to record the achievement.");
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={students.length === 0}
          className={buttonClass({ size: "sm" })}
        >
          <Plus size={14} aria-hidden="true" />
          Record achievement
        </button>
        {message ? (
          <p
            role={isError ? "alert" : "status"}
            className={cn(
              "text-xs",
              isError ? "text-rose-700" : "text-emerald-700",
            )}
          >
            {message}
          </p>
        ) : null}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record an achievement"
        description="Celebrate a milestone this student has reached."
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="achievement-form" disabled={pending}>
              {pending ? "Saving…" : "Save achievement"}
            </Button>
          </>
        }
      >
        <form id="achievement-form" className="space-y-4" onSubmit={handleSubmit}>
          <Field label="Student" htmlFor="achievement-student">
            <select
              id="achievement-student"
              name="studentId"
              required
              defaultValue=""
              className={inputClass}
            >
              <option value="" disabled>
                Select a student
              </option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} ({student.studentCode})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Achievement" htmlFor="achievement-title">
            <input
              id="achievement-title"
              name="title"
              required
              minLength={3}
              maxLength={200}
              className={inputClass}
              placeholder="Completed first full-stack project"
            />
          </Field>
          <Field label="Description" htmlFor="achievement-description">
            <textarea
              id="achievement-description"
              name="description"
              rows={3}
              maxLength={1000}
              className={inputClass}
              placeholder="What the student did and why it matters."
            />
          </Field>
          <p className="flex items-center gap-2 rounded-xl bg-uhms-blue-soft px-3 py-2 text-xs text-uhms-navy">
            <Award size={14} aria-hidden="true" />
            Achievements are visible to the student and their instructors.
          </p>
        </form>
      </Modal>
    </>
  );
}
