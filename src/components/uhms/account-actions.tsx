"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, buttonClass, inputClass } from "./primitives";
import { Modal } from "./modal";
import { cn } from "./cn";

export type AccountActionTarget = {
  userId: string;
  name: string;
  email: string;
  firstName?: string;
  lastName?: string;
  isActive: boolean;
  deletedAt: string | null;
  role?: string;
};

/**
 * Shared administrator controls for any user account. Deactivation and
 * archiving keep the academic record; permanent deletion is only offered when
 * the account holds no academic records.
 */
export default function AccountActions({
  target,
}: {
  target: AccountActionTarget;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function call(
    url: string,
    method: "PATCH" | "DELETE",
    body: unknown,
    key: string,
  ) {
    setPending(key);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(result.message ?? "Unable to update this account.");
        return;
      }

      setIsError(false);
      setMessage(result.message ?? "Account updated.");
      setEditing(false);
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Unable to connect to the server. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function editAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await call(
      `/api/users/${target.userId}`,
      "PATCH",
      {
        firstName: data.get("firstName"),
        lastName: data.get("lastName"),
        email: data.get("email"),
        phone: String(data.get("phone") ?? ""),
      },
      "edit",
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setEditing(true);
            setMessage("");
          }}
          className="text-xs font-semibold text-uhms-blue hover:text-blue-800"
        >
          Edit
        </button>
        <button
          type="button"
          disabled={pending !== null || Boolean(target.deletedAt)}
          onClick={() =>
            void call(
              `/api/users/${target.userId}`,
              "PATCH",
              {
                isActive: !target.isActive,
                deactivationReason: target.isActive
                  ? "Deactivated from the account list"
                  : undefined,
              },
              "status",
            )
          }
          className={cn(
            "text-xs font-semibold disabled:opacity-40",
            target.isActive
              ? "text-amber-700 hover:text-amber-900"
              : "text-emerald-700 hover:text-emerald-900",
          )}
        >
          {pending === "status"
            ? "Saving…"
            : target.isActive
              ? "Deactivate"
              : "Reactivate"}
        </button>
        {!target.deletedAt ? (
          <button
            type="button"
            disabled={pending !== null}
            onClick={() => {
              if (
                !window.confirm(
                  `Archive ${target.name}? Sign-in is disabled and all academic history is kept.`,
                )
              ) {
                return;
              }
              void call(`/api/users/${target.userId}`, "DELETE", undefined, "archive");
            }}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
          >
            {pending === "archive" ? "Archiving…" : "Archive"}
          </button>
        ) : (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
            Archived
          </span>
        )}
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => {
            if (
              !window.confirm(
                `Permanently delete ${target.name}? This is only allowed when the account has no academic records, and it cannot be undone.`,
              )
            ) {
              return;
            }
            void call(
              `/api/users/${target.userId}?permanent=true`,
              "DELETE",
              undefined,
              "delete",
            );
          }}
          className="text-xs font-semibold text-rose-700 hover:text-rose-900 disabled:opacity-40"
        >
          {pending === "delete" ? "Deleting…" : "Delete"}
        </button>
      </div>

      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "max-w-64 text-right text-[11px] leading-4",
            isError ? "text-rose-700" : "text-emerald-700",
          )}
        >
          {message}
        </p>
      ) : null}

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={`Edit ${target.name}`}
        description="Changes are recorded in the administrative audit trail."
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" form="account-edit-form" disabled={pending === "edit"}>
              {pending === "edit" ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        <form id="account-edit-form" className="space-y-4" onSubmit={editAccount}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="account-first-name">
              <input
                id="account-first-name"
                name="firstName"
                className={inputClass}
                defaultValue={target.firstName ?? target.name.split(" ")[0] ?? ""}
                required
                minLength={2}
              />
            </Field>
            <Field label="Last name" htmlFor="account-last-name">
              <input
                id="account-last-name"
                name="lastName"
                className={inputClass}
                defaultValue={target.lastName ?? target.name.split(" ").slice(1).join(" ")}
                required
                minLength={2}
              />
            </Field>
          </div>
          <Field label="Email address" htmlFor="account-email">
            <input
              id="account-email"
              name="email"
              type="email"
              className={inputClass}
              defaultValue={target.email}
              required
            />
          </Field>
          <Field label="Phone (optional)" htmlFor="account-phone">
            <input id="account-phone" name="phone" className={inputClass} />
          </Field>
        </form>
      </Modal>

      <span className="sr-only">{buttonClass({ variant: "ghost", size: "sm" })}</span>
    </div>
  );
}
