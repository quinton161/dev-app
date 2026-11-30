"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Read-only value with a copy button, used for codes and one-time links. */
export function CopyValue({
  label,
  value,
  hint,
  multiline = false,
}: {
  label: string;
  value: string;
  hint?: string;
  multiline?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-xl border border-hairline bg-slate-50 p-3.5">
      <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
        {label}
      </p>
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <code
          className={
            multiline
              ? "min-w-0 flex-1 font-mono text-xs break-all text-slate-800"
              : "min-w-0 flex-1 truncate font-mono text-xs text-slate-800"
          }
        >
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 ring-inset transition hover:bg-slate-50"
        >
          {copied ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Copy size={13} aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {hint ? (
        <p className="mt-2 text-xs leading-5 text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
