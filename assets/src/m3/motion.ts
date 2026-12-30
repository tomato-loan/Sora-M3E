// M3 Expressive motion physics.
// Spring tokens come from the Material 3 Expressive motion scheme
// (androidx ExpressiveMotionTokens, md.sys.motion.spring.*): damping ratio / stiffness, mass 1.
// On the web the spec says: use springs where possible, otherwise curves that mimic them.
// We turn each spring into a CSS linear() easing plus a settle duration, and keep the
// cubic-bezier conversions published on m3.material.io as a fallback for old browsers.

export type SpringName =
  | "fastSpatial"
  | "defaultSpatial"
  | "slowSpatial"
  | "fastEffects"
  | "defaultEffects"
  | "slowEffects";

interface SpringSpec {
  damping: number;
  stiffness: number;
  // Fallback curve from the M3 "convert springs to curves" table.
  fallback: string;
  fallbackMs: number;
}

export const SPRINGS: Record<SpringName, SpringSpec> = {
  fastSpatial: { damping: 0.6, stiffness: 800, fallback: "cubic-bezier(0.42, 1.67, 0.21, 0.9)", fallbackMs: 350 },
  defaultSpatial: { damping: 0.8, stiffness: 380, fallback: "cubic-bezier(0.38, 1.21, 0.22, 1)", fallbackMs: 500 },
  slowSpatial: { damping: 0.8, stiffness: 200, fallback: "cubic-bezier(0.39, 1.29, 0.35, 0.98)", fallbackMs: 650 },
  fastEffects: { damping: 1, stiffness: 3800, fallback: "cubic-bezier(0.31, 0.94, 0.34, 1)", fallbackMs: 150 },
  defaultEffects: { damping: 1, stiffness: 1600, fallback: "cubic-bezier(0.34, 0.8, 0.34, 1)", fallbackMs: 200 },
  slowEffects: { damping: 1, stiffness: 800, fallback: "cubic-bezier(0.34, 0.88, 0.34, 1)", fallbackMs: 300 },
};

// Position of a unit step spring (from 0 to 1) at time t seconds.
const springPosition = (damping: number, stiffness: number, t: number) => {
  const w0 = Math.sqrt(stiffness);
  if (damping < 1) {
    const wd = w0 * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
};

export interface SpringEasing {
  easing: string;
  duration: number; // ms
}

const cache: Partial<Record<SpringName, SpringEasing>> = {};

const supportsLinear = (() => {
  try {
    return typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 1)");
  } catch {
    return false;
  }
})();

export const spring = (name: SpringName): SpringEasing => {
  const hit = cache[name];
  if (hit) return hit;
  const spec = SPRINGS[name];
  if (!supportsLinear) {
    return (cache[name] = { easing: spec.fallback, duration: spec.fallbackMs });
  }
  // Find the settle time: the moment after which the spring stays within 0.1% of its target.
  const dt = 1 / 600;
  let settle = 0;
  for (let t = 0; t < 3; t += dt) {
    if (Math.abs(1 - springPosition(spec.damping, spec.stiffness, t)) > 0.001) settle = t;
  }
  settle = Math.max(settle, 0.08);
  const steps = 48;
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const v = i === steps ? 1 : springPosition(spec.damping, spec.stiffness, (settle * i) / steps);
    points.push(String(Math.round(v * 10000) / 10000));
  }
  return (cache[name] = { easing: `linear(${points.join(", ")})`, duration: Math.round(settle * 1000) });
};

// Builds a CSS transition string, e.g. springTransition(["transform"], "fastSpatial").
export const springTransition = (props: string[], name: SpringName, delayMs = 0) => {
  const s = spring(name);
  return props.map((p) => `${p} ${s.duration}ms ${s.easing} ${delayMs}ms`).join(", ");
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Runs a heavy follow-up (a list refetch, a whole tab re-rendering) once a tapped selector has
// finished its colour change. Colour transitions run on the main thread, so a big render started
// in the same frame freezes them half way and the segment flashes a muddy mid-tone.
export const afterSelectionSettles = (fn: () => void) => {
  if (prefersReducedMotion()) {
    fn();
    return;
  }
  window.setTimeout(fn, spring("fastEffects").duration);
};
