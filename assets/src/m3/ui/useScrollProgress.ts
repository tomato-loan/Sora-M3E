import { RefObject, useEffect } from "react";

const scrollParent = (el: HTMLElement | null): HTMLElement | Window => {
  let p = el?.parentElement;
  while (p) {
    const s = getComputedStyle(p);
    if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
    p = p.parentElement;
  }
  return window;
};

// Writes 0..1 scroll progress into the CSS variable --sp on the element itself.
// No React state: scrolling never re-renders, styles read calc(var(--sp) * ...).
export const useScrollProgress = (ref: RefObject<HTMLElement>, range = 160) => {
  useEffect(() => {
    let target: HTMLElement | Window = window;
    let raf = 0;
    let last = -1;
    const read = () => {
      raf = 0;
      const top = target === window ? window.scrollY : (target as HTMLElement).scrollTop;
      const v = Math.round(Math.max(0, Math.min(1, top / range)) * 100) / 100;
      if (v !== last && ref.current) {
        last = v;
        ref.current.style.setProperty("--sp", String(v));
      }
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    const attach = () => {
      target.removeEventListener("scroll", on);
      target = scrollParent(ref.current);
      target.addEventListener("scroll", on, { passive: true });
      read();
    };
    attach();
    const t = window.setTimeout(attach, 800);
    return () => {
      window.clearTimeout(t);
      target.removeEventListener("scroll", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [range]);
};
