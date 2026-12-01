"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  Button,
  Field,
  inputClass,
} from "@/src/components/uhms/primitives";
import { Modal } from "@/src/components/uhms/modal";
import { cn } from "@/src/components/uhms/cn";

export default function ProjectSubmissionForm({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const requirements = String(data.get("requirements") ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const response = await fetch("/api/project-assessments/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl: data.get("repoUrl"),
          scope: data.get("scope"),
          requirements,
        }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to submit the project.");
        return;
      }

      setIsError(Boolean((result as { analysisError?: string }).analysisError));
      setMessage(result.message ?? "Project submitted for review.");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            isError
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {message}
        </p>
      ) : null}

      <Button
        variant={variant}
        type="button"
        onClick={() => {
          setMessage("");
          setIsError(false);
          setOpen(true);
        }}
      >
        <Plus size={16} aria-hidden="true" />
        Submit a project
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Submit a GitHub project"
        description="Describe what the project is meant to do. The AI reviewer reads your repository and checks the code against that scope before your instructor approves the result."
        footer={
          <>
            <Button
              variant="secondary"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="project-submission-form" disabled={pending}>
              {pending ? "Reading your code…" : "Submit for review"}
            </Button>
          </>
        }
      >
        <form
          id="project-submission-form"
          className="space-y-4"
          onSubmit={handleSubmit}
        >
          <Field
            label="GitHub repository URL"
            htmlFor="project-repo"
            hint="The repository must be public so the AI reviewer and your instructor can read it."
          >
            <input
              id="project-repo"
              name="repoUrl"
              type="url"
              required
              maxLength={500}
              className={inputClass}
              placeholder="https://github.com/your-username/your-project"
            />
          </Field>

          <Field
            label="Project scope"
            htmlFor="project-scope"
            hint="What the project does, who it is for, the main screens or endpoints, the data it stores and anything else you built. This is the specification the code is marked against."
          >
            <textarea
              id="project-scope"
              name="scope"
              rows={6}
              required
              minLength={20}
              maxLength={4000}
              className={inputClass}
              placeholder={
                "Example: A clinic booking system. Patients register and log in, book an appointment from a calendar, and see their booking history. Staff sign in to an admin dashboard, confirm or cancel bookings and mark them completed. Data is stored in PostgreSQL: users, appointments and services. Built with Next.js and Prisma."
              }
            />
          </Field>

          <Field
            label="Required features (one per line, optional)"
            htmlFor="project-requirements"
            hint="Each line becomes one item on the checklist the AI verifies. Leave it empty and the AI will derive the checklist from your scope."
          >
            <textarea
              id="project-requirements"
              name="requirements"
              rows={4}
              maxLength={3000}
              className={inputClass}
              placeholder={
                "Patient registration and login\nAppointment booking with date and time\nStaff dashboard to approve or cancel bookings\nAppointments stored in the database"
              }
            />
          </Field>

          <p className="glass-tile rounded-2xl px-3 py-2 text-xs leading-5 text-slate-600">
            The AI reads your README, file tree and key source files, then reports
            what it found for each requirement with the file it found it in. It
            cannot see anything outside the repository. Nothing is graded until
            your instructor reviews that report and saves a final score.
          </p>
        </form>
      </Modal>
    </div>
  );
}
