"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { CopyValue } from "@/src/components/uhms/copy-value";

export type ResetRequestRow = {
  id: string;
  status: "REQUESTED" | "ISSUED";
  requestedAt: string;
  name: string;
  email: string;
};

const statusStyles: Record<ResetRequestRow["status"], string> = {
  REQUESTED: "bg-amber-50 text-amber-800 ring-amber-600/20",
  ISSUED: "bg-blue-50 text-blue-800 ring-blue-600/20",
};

export function PasswordResetRequests({
  initialRequests,
}: {
  initialRequests: ResetRequestRow[];
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  async function issueLink(id: string) {
    setBusyId(id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/staff/password-resets/${id}`, {
        method: "POST",
      });
      const payload = (await response.json()) as {
        message?: string;
        resetUrl?: string;
      };

      if (!response.ok || !payload.resetUrl) {
        setError(payload.message ?? "Unable to issue a reset link.");
        return;
      }

      const absolute = `${window.location.origin}${payload.resetUrl}`;
      setLinks((current) => ({ ...current, [id]: absolute }));
      setMessage(payload.message ?? "Reset link issued.");
      setRequests((current) =>
        current.map((request) =>
          request.id === id ? { ...request, status: "ISSUED" } : request,
        ),
      );
    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div>
      {error ? (
        <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      {requests.length === 0 ? (
        <div className="glass-tile rounded-2xl border-dashed px-5 py-8 text-center">
          <KeyRound
            aria-hidden="true"
            className="mx-auto mb-2 text-uhms-blue"
            size={22}
          />
          <p className="text-sm font-semibold text-slate-800">No reset requests</p>
          <p className="mt-1 text-sm text-slate-600">
            Requests sent from the sign-in page appear here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-white/50">
          {requests.map((request) => (
            <li key={request.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{request.name}</p>
                  <p className="text-sm text-slate-600">{request.email}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset ${statusStyles[request.status]}`}
                    >
                      {request.status === "REQUESTED"
                        ? "Awaiting link"
                        : "Link issued"}
                    </span>
                    <span>
                      Requested{" "}
                      {new Date(request.requestedAt).toLocaleDateString()}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void issueLink(request.id)}
                  disabled={busyId === request.id}
                  className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-60"
                >
                  <KeyRound size={13} aria-hidden="true" />
                  {busyId === request.id
                    ? "Issuing..."
                    : request.status === "REQUESTED"
                      ? "Issue reset link"
                      : "Issue new link"}
                </button>
              </div>
              {links[request.id] ? (
                <div className="mt-2.5">
                  <CopyValue
                    label="One-time reset link"
                    value={links[request.id]!}
                    hint="Share it privately. It expires after one hour and works once."
                    multiline
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {requests.length > 0 ? (
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Issuing a new link cancels any earlier unused link for that account.
        </p>
      ) : null}
    </div>
  );
}
