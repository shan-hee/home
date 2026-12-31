import type { Transition } from "motion/react";

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 32,
  mass: 0.7,
};

export const SPRING_SMOOTH: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 30,
  mass: 0.85,
};

export const SPRING_GENTLE: Transition = {
  type: "spring",
  stiffness: 240,
  damping: 26,
  mass: 0.9,
};

export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const POPOVER_TRANSITION: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 30,
  mass: 0.72,
};

export const OVERLAY_TRANSITION: Transition = {
  duration: 0.2,
  ease: EASE_OUT_EXPO,
};

export const TAB_INDICATOR_TRANSITION: Transition = {
  type: "spring",
  stiffness: 500,
  damping: 36,
  mass: 0.65,
};

export const PANEL_CONTENT_VARIANTS = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT_EXPO } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: "easeIn" as const } },
};
