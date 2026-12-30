// M3 Expressive spring tokens for the motion engine (damping ratio, stiffness, mass 1).
import type { Transition } from "motion/react";

const sp = (ratio: number, stiffness: number): Transition => ({
  type: "spring",
  stiffness,
  damping: 2 * ratio * Math.sqrt(stiffness),
  mass: 1,
});

export const SP = {
  fastSpatial: sp(0.6, 800),
  defaultSpatial: sp(0.8, 380),
  slowSpatial: sp(0.8, 200),
  fastEffects: sp(1, 3800),
  defaultEffects: sp(1, 1600),
  slowEffects: sp(1, 800),
  // A touch more bounce for hero moments (FAB menu, sheet settle, nav pill).
  bouncy: sp(0.55, 520),
  gentle: sp(0.7, 160),
};
