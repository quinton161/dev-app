"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Fade + rise used for a whole dashboard page. Remounts when the pathname
 * changes so navigation replays the entrance instead of snapping.
 */
export function PageTransition({
  routeKey,
  children,
}: {
  routeKey: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        initial={reduced ? false : { opacity: 0, y: 12, scale: 0.996 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.998 }}
        transition={{ duration: reduced ? 0.12 : 0.42, ease }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Fades content up as it scrolls into view (once). */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

/** Container that staggers its `StaggerItem` children into view. */
export function Stagger({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: reduced ? 0 : 0.07, delayChildren: delay },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.988 },
        visible: { opacity: 1, y: 0, scale: 1 },
      }}
      transition={{ duration: 0.5, ease }}
    >
      {children}
    </motion.div>
  );
}

/** Generic revealed container used for sections that animate in on mount. */
export function AnimatedContainer({
  children,
  className,
  delay = 0,
  y = 16,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

/** Glass dropdown/popover that scales and fades from its anchor. */
export function FloatingPanel({
  children,
  className,
  align = "right",
  role,
}: {
  children: ReactNode;
  className?: string;
  align?: "left" | "right";
  role?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      role={role}
      initial={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              y: -8,
              scale: 0.965,
              transformOrigin:
                align === "right" ? "top right" : "top left",
            }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -5, scale: 0.978 }}
      transition={{ type: "spring", stiffness: 460, damping: 36, mass: 0.7 }}
    >
      {children}
    </motion.div>
  );
}

export const GlassDropdown = FloatingPanel;
