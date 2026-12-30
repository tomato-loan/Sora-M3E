import * as React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { afterSelectionSettles, springTransition } from "../../m3/motion.ts";
import { Box, ButtonBase, useMediaQuery, useTheme } from "@mui/material";

export interface Tab<T> {
  label: React.ReactNode;
  value: T;
  icon?: React.ReactElement;
}

export interface ResponsiveTabsProps<T> {
  tabs: Tab<T>[];
  value: T;
  onChange: (event: React.SyntheticEvent, value: T) => void;
}

// M3 Expressive connected button group used as page tabs
// (m3.material.io/components/button-groups/specs, "Connected button group").
// Segments sit 2dp apart: the outer corners are fully round, the inner corners stay small.
// The selected segment fills with primary and morphs into a full pill; a pressed segment
// squeezes its corners. Shape and color ride the M3 fast spatial / effects springs.
// Too many segments for the width: the row scrolls sideways and fades at the clipped edge.
const ResponsiveTabs = <T,>({ tabs, value, onChange }: ResponsiveTabsProps<T>) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  // The tapped segment lights up in this frame; the page behind it (often a list that refetches,
  // or a value kept in the URL that lands a tick later) follows once the segment has settled, so
  // the selection change never stalls half way between the two colours.
  const [shown, setShown] = useState<{ v: T } | null>(null);
  useEffect(() => setShown(null), [value]);
  const current = shown ? shown.v : value;
  const select = (e: React.SyntheticEvent, v: T) => {
    setShown({ v });
    afterSelectionSettles(() => onChange(e, v));
  };
  const selectedIndex = Math.max(
    0,
    tabs.findIndex((t) => t.value == current),
  );

  const measure = () => {
    const el = rowRef.current;
    if (!el) return;
    const start = el.scrollLeft > 2;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((e) => (e.start === start && e.end === end ? e : { start, end }));
  };

  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tabs.length]);

  // Keep the selected segment in view when it changes.
  useEffect(() => {
    const el = rowRef.current;
    const btn = el?.children[selectedIndex] as HTMLElement | undefined;
    if (!el || !btn) return;
    const left = btn.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft + 8 || left + btn.offsetWidth > el.scrollLeft + el.clientWidth - 8) {
      el.scrollTo({ left: Math.max(0, left - 24), behavior: "smooth" });
    }
  }, [selectedIndex]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (selectedIndex + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    select(e, tabs[next].value);
    (rowRef.current?.children[next] as HTMLElement | undefined)?.focus();
  };

  const h = isMobile ? 40 : 48;
  const inner = 8;
  const mask =
    edges.start && edges.end
      ? "linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent)"
      : edges.end
        ? "linear-gradient(90deg, #000 calc(100% - 32px), transparent)"
        : edges.start
          ? "linear-gradient(90deg, transparent, #000 32px)"
          : undefined;

  return (
    <Box sx={{ maxWidth: "100%", overflow: "hidden" }}>
      <Box
        ref={rowRef}
        role="tablist"
        onScroll={measure}
        onKeyDown={onKeyDown}
        sx={{
          display: "flex",
          gap: "2px",
          overflowX: "auto",
          overflowY: "hidden",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          WebkitMaskImage: mask,
          maskImage: mask,
          py: "2px",
        }}
      >
        {tabs.map((tab, i) => {
          const selected = i === selectedIndex;
          const first = i === 0;
          const last = i === tabs.length - 1;
          const r = (outer: boolean) => (selected || outer ? h / 2 : inner);
          return (
            <ButtonBase
              key={String(tab.value)}
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={(e) => !selected && select(e, tab.value)}
              sx={{
                flexShrink: 0,
                height: h,
                px: isMobile ? 2 : 2.5,
                gap: 1,
                fontSize: isMobile ? "0.875rem" : "0.9375rem",
                fontWeight: selected ? 600 : 500,
                letterSpacing: "0.01em",
                whiteSpace: "nowrap",
                touchAction: "manipulation",
                bgcolor: selected ? theme.m3.primary : theme.m3.surfaceContainerHigh,
                color: selected ? theme.m3.onPrimary : theme.m3.onSurfaceVariant,
                borderTopLeftRadius: `${r(first)}px`,
                borderBottomLeftRadius: `${r(first)}px`,
                borderTopRightRadius: `${r(last)}px`,
                borderBottomRightRadius: `${r(last)}px`,
                transition: [
                  springTransition(["border-radius"], "fastSpatial"),
                  springTransition(["background-color", "color"], "fastEffects"),
                ].join(", "),
                "& .MuiTouchRipple-root": { borderRadius: "inherit" },
                "& .m3-tab-icon": {
                  display: "flex",
                  "& svg": { fontSize: 20 },
                  transition: "transform 350ms var(--m3-spring-fast-spatial)",
                  transform: selected ? "scale(1)" : "scale(0.92)",
                },
                "&:hover": {
                  bgcolor: selected ? theme.m3.primary : theme.m3.surfaceContainerHighest,
                  color: selected ? theme.m3.onPrimary : theme.m3.onSurface,
                },
                "&.Mui-focusVisible": {
                  outline: `2px solid ${theme.m3.secondary}`,
                  outlineOffset: 2,
                },
                "&:active": {
                  borderRadius: selected ? `${h / 2 - 6}px` : `${inner / 2}px`,
                },
              }}
            >
              {tab.icon && !isMobile && <span className="m3-tab-icon">{tab.icon}</span>}
              {tab.label}
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
};

export default ResponsiveTabs;
