"use client";

/**
 * One entry point for the UHMS glass design system. Feature pages can import
 * the primitives, surfaces and motion wrappers they need from here without
 * caring which module implements them.
 */
export {
  Button,
  buttonClass,
  Card,
  Card as GlassCard,
  DataTable,
  EmptyState,
  GlassButton,
  GlassPanel,
  inputClass,
  LoadingState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  ProgressBar,
  selectClass,
  SectionHeading,
  StatusBadge,
  TrendChart,
} from "./primitives";

export { Modal, GlassModal } from "./modal";
export {
  AnimatedContainer,
  FloatingPanel,
  FloatingPanel as GlassDropdown,
  PageTransition,
  Reveal,
  Stagger,
  StaggerItem,
} from "./motion";
export { GlassTooltip } from "./tooltip";
