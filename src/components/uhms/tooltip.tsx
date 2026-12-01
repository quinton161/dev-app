"use client";

import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "./cn";

const placements = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
} as const;

/**
 * Lightweight, keyboard-accessible tooltip that floats on its own glass layer.
 * The trigger stays the original element; the label is announced through
 * aria-describedby when visible.
 */
export function GlassTooltip({
  label,
  children,
  placement = "top",
  className,
  delay = 120,
  enabled = true,
}: {
  label: string;
  children: ReactNode;
  placement?: keyof typeof placements;
  className?: string;
  delay?: number;
  enabled?: boolean;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const visible = enabled && open;

  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={() => setOpen(false)}
      aria-describedby={visible ? id : undefined}
    >
      {children}
      <AnimatePresence>
        {visible ? (
          <motion.span
            id={id}
            role="tooltip"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 3 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 2 }}
            transition={{ duration: 0.18, delay: reduced ? 0 : delay / 1000 }}
            className={cn(
              "glass-popover pointer-events-none absolute z-50 w-max max-w-56 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-normal text-slate-700",
              placements[placement],
            )}
          >
            {label}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
