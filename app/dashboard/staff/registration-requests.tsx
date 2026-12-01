"use client";

import { useState } from "react";
import { Check, UserCheck, UserX, X } from "lucide-react";

export type RegistrationRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  username: string | null;
  studentCode: string | null;
  submittedAt: string;
};

export function RegistrationRequests({
  initialRegistrations,
}: {
  initialRegistrations: RegistrationRow[];
}) {
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  async function decide(id: string, decision: "APPROVE" | "REJECT") {
    setBusyId(id);
    setMessage("");
    setError("");

    try {
      const response = await fetch(`/api/staff/registrations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        setError(payload.message ?? "Unable to update this registration.");
        return;
      }

      setMessage(payload.message ?? "Registration updated.");
      setRegistrations((current) => current.filter((item) => item.id !== id));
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

      {registrations.length === 0 ? (
        <div className="glass-tile rounded-2xl border-dashed px-5 py-8 text-center">
          <UserCheck
            aria-hidden="true"
            className="mx-auto mb-2 text-uhms-blue"
            size={22}
          />
          <p className="text-sm font-semibold text-slate-800">Nothing to review</p>
          <p className="mt-1 text-sm text-slate-600">
            New self-service student registrations appear here for approval.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-white/50">
          {registrations.map((registration) => (
            <li key={registration.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{registration.name}</p>
                  <p className="text-sm text-slate-600">{registration.email}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[
                      registration.phone,
                      registration.username ? `@${registration.username}` : null,
                      registration.studentCode,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No extra details"}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Submitted{" "}
                    {new Date(registration.submittedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => void decide(registration.id, "APPROVE")}
                    disabled={busyId === registration.id}
                    className="press sheen-hover inline-flex items-center gap-1.5 rounded-2xl border border-emerald-300/50 bg-[linear-gradient(135deg,#34d399,#059669)] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_14px_28px_-16px_rgba(5,150,105,0.9)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Check size={13} aria-hidden="true" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(registration.id, "REJECT")}
                    disabled={busyId === registration.id}
                    className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50/80 disabled:opacity-60"
                  >
                    <X size={13} aria-hidden="true" />
                    Decline
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {registrations.length > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <UserX size={13} aria-hidden="true" />
          Declining keeps the record but prevents sign-in.
        </p>
      ) : null}
    </div>
  );
}
