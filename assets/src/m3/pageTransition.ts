import { prefersReducedMotion } from "./motion.ts";

// Page-to-page motion (M3 shared axis X, container transform for the home entry button).
//
// Every router navigation that changes the pathname runs inside a View Transition, so the
// old page is a snapshot and is never kept mounted while the new one renders (no doubled
// effects or requests). The direction comes from where the destination sits in the app's
// navigation order, or "back" for history pops. The keyframes live in the theme's global
// styles (::view-transition-*(m3-page) and (m3-hero)).
//
// Theme changes use their own circle reveal on the root; they set html[data-vt="theme"] so
// these named groups step aside while it runs.

const ORDER = [
  "/",
  "/session",
  "/home",
  "/shared_with_me",
  "/trash",
  "/shares",
  "/tasks",
  "/connections",
  "/shop",
  "/settings",
  "/profile",
  "/admin",
];

const rank = (pathname: string) => {
  if (pathname === "/") return 0;
  let best = -1;
  ORDER.forEach((p, i) => {
    if (p !== "/" && (pathname === p || pathname.startsWith(p + "/"))) best = i;
  });
  return best;
};

const setDir = (dir: "forward" | "back") => {
  document.documentElement.dataset.navDir = dir;
};

const targetPath = (to: unknown): string | null => {
  try {
    if (typeof to === "string") return new URL(to, window.location.href).pathname;
    if (to && typeof to === "object" && "pathname" in to) {
      const p = (to as { pathname?: string }).pathname;
      return p ? new URL(p, window.location.href).pathname : window.location.pathname;
    }
  } catch {
    return null;
  }
  return null;
};

export const installPageTransitions = (router: { navigate: (...args: any[]) => Promise<void> }) => {
  if (typeof document === "undefined" || !("startViewTransition" in document)) return;
  window.addEventListener("popstate", () => setDir("back"));
  const navigate = router.navigate.bind(router) as (to: any, opts?: any) => Promise<void>;
  (router as any).navigate = (to: any, opts?: any) => {
    if (typeof to === "number") {
      setDir(to < 0 ? "back" : "forward");
      return navigate(to, opts);
    }
    const next = targetPath(to);
    const current = window.location.pathname;
    if (!next || next === current || prefersReducedMotion() || document.documentElement.dataset.vt === "theme") {
      return navigate(to, opts);
    }
    const a = rank(current);
    const b = rank(next);
    setDir(a >= 0 && b >= 0 && b < a ? "back" : "forward");
    return navigate(to, { ...opts, unstable_viewTransition: true });
  };
};
