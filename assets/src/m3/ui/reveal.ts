import { flushSync } from "react-dom";
import { prefersReducedMotion } from "../motion.ts";

// Theme changes, made fast on every device.
//
// The control that was tapped updates on its own first (optimistic state in the selector),
// then the new theme is applied on the next frame so the tap feedback paints before the
// app re-renders. Rapid taps collapse into one re-theme: only the last choice is applied.
//
// On desktop with a fine pointer the change spreads as a short circle from the click point
// (View Transitions API). Phones and touch screens never use it: a view transition
// snapshots the whole page and swallows taps while it runs, which made switching feel laggy
// and need several taps.
let pending: (() => void) | null = null;
let scheduled = false;

const finePointer = () => {
  try {
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches && window.innerWidth >= 600;
  } catch {
    return false;
  }
};

let revealRunning = false;

export const withReveal = (e: { clientX: number; clientY: number } | undefined, apply: () => void) => {
  pending = apply;
  if (scheduled) return;
  scheduled = true;
  // Let the pressed / selected state of the control paint first.
  requestAnimationFrame(() =>
    setTimeout(() => {
      scheduled = false;
      const run = pending;
      pending = null;
      if (!run) return;
      const doc = document as any;
      if (!doc.startViewTransition || prefersReducedMotion() || !e || !finePointer() || revealRunning) {
        run();
        return;
      }
      const x = e.clientX || window.innerWidth / 2;
      const y = e.clientY || window.innerHeight / 2;
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      revealRunning = true;
      // Named page groups step aside so the whole screen takes the circle.
      document.documentElement.dataset.vt = "theme";
      const vt = doc.startViewTransition(() => flushSync(run));
      vt.finished.finally(() => {
        revealRunning = false;
        delete document.documentElement.dataset.vt;
      });
      vt.ready
        .then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 380, easing: "cubic-bezier(0.2, 0, 0, 1)", pseudoElement: "::view-transition-new(root)" },
          );
        })
        .catch(() => {});
    }, 0),
  );
};
