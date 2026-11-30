"use client";

import { useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Loader2,
} from "lucide-react";
import { cn } from "./cn";

export const authInputClass =
  "w-full rounded-2xl border bg-white/60 py-3 text-sm text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md outline-none transition placeholder:text-slate-400 disabled:bg-white/40 disabled:text-slate-500";

export function AuthHeading({
  title,
  description,
  aside,
}: {
  title: string;
  description: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-7">
      {aside ? <div className="mb-4">{aside}</div> : null}
      <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[1.75rem]">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    </div>
  );
}

export function AuthInput({
  id,
  label,
  error,
  hint,
  icon: Icon,
  suffix,
  optional,
  className,
  ...props
}: ComponentPropsWithoutRef<"input"> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  icon?: LucideIcon;
  suffix?: ReactNode;
  optional?: boolean;
}) {
  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-baseline justify-between gap-2 text-sm font-medium text-slate-700"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-[11px] font-normal text-slate-400">Optional</span>
        ) : null}
      </label>
      <div className="relative">
        {Icon ? (
          <Icon
            aria-hidden="true"
            size={17}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
          />
        ) : null}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            authInputClass,
            "px-3.5 focus:ring-4",
            Icon ? "pl-10.5" : undefined,
            suffix ? "pr-12" : undefined,
            error
              ? "border-rose-300 focus:border-rose-400 focus:ring-rose-200/60"
              : "border-white/75 focus:border-uhms-blue/60 focus:bg-white/85 focus:ring-blue-500/15",
            className,
          )}
          {...props}
        />
        {suffix ? (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">
            {suffix}
          </div>
        ) : null}
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          className="flex items-start gap-1.5 text-xs font-medium text-rose-700"
        >
          <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function AuthPasswordInput({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete = "new-password",
  showStrength = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  autoComplete?: string;
  showStrength?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <AuthInput
        id={id}
        label={label}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        error={error}
        hint={hint}
        maxLength={72}
        suffix={
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        }
      />
      {showStrength && value.length > 0 ? <PasswordStrength value={value} /> : null}
    </div>
  );
}

export function passwordScore(value: string) {
  if (value.length === 0) {
    return 0;
  }

  let score = 0;
  if (value.length >= 12) score += 1;
  if (value.length >= 16) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^\w\s]/.test(value)) score += 1;

  return Math.min(4, score);
}

const strengthLabels = ["Too short", "Weak", "Fair", "Strong", "Excellent"];

function PasswordStrength({ value }: { value: string }) {
  const score = passwordScore(value);

  return (
    <div>
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              score >= bar
                ? score >= 3
                  ? "bg-emerald-500"
                  : score === 2
                    ? "bg-amber-500"
                    : "bg-rose-500"
                : "bg-slate-200",
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">
        Password strength:{" "}
        <span className="font-semibold text-slate-700">
          {strengthLabels[score] ?? "Weak"}
        </span>{" "}
        · use 12+ characters
      </p>
    </div>
  );
}

export function AuthSelect({
  id,
  label,
  error,
  hint,
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<"select"> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
                  className={cn(
            authInputClass,
            "px-3 focus:ring-4",
            error
              ? "border-rose-300 focus:border-rose-400 focus:ring-rose-200/60"
              : "border-white/75 focus:border-uhms-blue/60 focus:bg-white/85 focus:ring-blue-500/15",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="flex items-start gap-1.5 text-xs font-medium text-rose-700">
          <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-5 text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function AuthCheckbox({
  id,
  checked,
  onChange,
  error,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-start gap-2.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-uhms-blue accent-uhms-blue"
        />
        <label htmlFor={id} className="text-xs leading-5 text-slate-600">
          {children}
        </label>
      </div>
      {error ? (
        <p className="mt-1.5 ml-6.5 flex items-start gap-1.5 text-xs font-medium text-rose-700">
          <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

const alertTones = {
  error: "border-rose-200 bg-rose-50 text-rose-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  info: "border-blue-200 bg-blue-50 text-blue-900",
} as const;

export function AuthAlert({
  tone = "error",
  children,
}: {
  tone?: keyof typeof alertTones;
  children: ReactNode;
}) {
  const Icon =
    tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm leading-6",
        alertTones[tone],
      )}
    >
      <Icon size={16} className="mt-1 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function AuthSubmitButton({
  children,
  loading,
  loadingLabel = "Please wait...",
  disabled,
  variant = "primary",
}: {
  children: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  variant?: "primary" | "secondary";
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={cn(
        "press inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60",
        variant === "primary"
          ? "border border-blue-400/40 bg-[linear-gradient(135deg,#2f6bff_0%,#1d4ed8_58%,#1739a8_100%)] text-white shadow-[0_16px_32px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-[1.07]"
          : "border border-white/75 bg-white/55 text-slate-700 backdrop-blur-md hover:bg-white/80",
      )}
    >
      {loading ? (
        <>
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function AuthFooterLinks({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 text-center text-sm text-slate-600">{children}</p>
  );
}
