import { alpha, Shadows } from "@mui/material";
import { ThemeOptions } from "@mui/material/styles/createTheme";
import Warning from "../component/Icons/Warning.tsx";
import { spring, springTransition } from "./motion.ts";
import { generateColors, M3Colors, M3Mode } from "./scheme.ts";
import { SpringGrowTransition, SpringPopTransition } from "./SpringTransition.tsx";

// M3 corner radius scale (m3.material.io/styles/shape/corner-radius-scale).
export const SHAPE = {
  none: 0,
  extraSmall: 4,
  small: 8,
  medium: 12,
  large: 16,
  largeIncreased: 20,
  extraLarge: 28,
  extraLargeIncreased: 32,
  extraExtraLarge: 48,
  full: 999,
};

// A spring-animated corner must never travel from 999px: the fast spatial spring overshoots
// about 10% of the distance, so 999 → 12 dips below zero and the shape flashes square corners
// (the long-press bug). Animated pills use their real half-height instead.
export const PILL = (height: number) => Math.round(height / 2);

// CJK-friendly stack. Roboto is bundled for Latin; Chinese falls through to the system's
// own UI face (HarmonyOS Sans, MiSans, PingFang, Microsoft YaHei, Noto/Source Han).
// No web font is fetched for CJK, so nothing depends on Google Fonts.
export const FONT_STACK = [
  "Roboto",
  '"HarmonyOS Sans SC"',
  "MiSans",
  '"PingFang SC"',
  '"Hiragino Sans GB"',
  '"Microsoft YaHei UI"',
  '"Microsoft YaHei"',
  '"Noto Sans SC"',
  '"Noto Sans CJK SC"',
  '"Source Han Sans SC"',
  "system-ui",
  "-apple-system",
  '"Segoe UI"',
  "sans-serif",
].join(",");

declare module "@mui/material/styles" {
  interface Theme {
    m3: M3Colors;
  }
  interface ThemeOptions {
    m3?: M3Colors;
  }
}

// Subtle, M3-like elevation: levels 1-5, mapped over MUI's 25 shadow slots.
const elevation = (mode: M3Mode): Shadows => {
  const c = mode === "dark" ? "0,0,0" : "16,24,32";
  const lv = [
    "none",
    `0 1px 2px rgba(${c},0.12), 0 1px 3px 1px rgba(${c},0.06)`,
    `0 1px 2px rgba(${c},0.12), 0 2px 6px 2px rgba(${c},0.06)`,
    `0 1px 3px rgba(${c},0.12), 0 4px 8px 3px rgba(${c},0.06)`,
    `0 2px 3px rgba(${c},0.12), 0 6px 10px 4px rgba(${c},0.06)`,
    `0 4px 4px rgba(${c},0.12), 0 8px 12px 6px rgba(${c},0.06)`,
  ];
  const arr: string[] = [];
  for (let i = 0; i < 25; i++) {
    arr.push(i === 0 ? "none" : i <= 2 ? lv[1] : i <= 4 ? lv[2] : i <= 8 ? lv[3] : i <= 12 ? lv[4] : lv[5]);
  }
  return arr as Shadows;
};

const enc = (hex: string) => encodeURIComponent(hex);
const checkIcon = (color: string) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='${enc(
    color,
  )}' d='M9.55 17.65 4.4 12.5l1.4-1.4 3.75 3.75 8.6-8.6 1.4 1.4z'/%3E%3C/svg%3E")`;

const pressMorph = (rest: number, pressed: number) => ({
  borderRadius: rest,
  transition: [
    springTransition(["border-radius"], "fastSpatial"),
    springTransition(["background-color", "color", "border-color", "box-shadow"], "fastEffects"),
  ].join(", "),
  "&:active": {
    borderRadius: pressed,
  },
});

export const buildM3ThemeOptions = (base: ThemeOptions, mode: M3Mode, seed: string, compact = false): ThemeOptions => {
  const c = generateColors(seed, mode);
  const dark = mode === "dark";
  const effects = spring("defaultEffects");
  const spatial = spring("defaultSpatial");

  return {
    ...base,
    m3: c,
    palette: {
      ...base.palette,
      mode,
      primary: {
        main: c.primary,
        contrastText: c.onPrimary,
        light: dark ? c.onPrimaryContainer : c.inversePrimary,
        dark: dark ? c.inversePrimary : c.onPrimaryContainer,
      },
      secondary: {
        main: c.secondary,
        contrastText: c.onSecondary,
      },
      error: { main: c.error, contrastText: c.onError },
      warning: { main: c.warning, contrastText: c.onWarning },
      success: { main: c.success, contrastText: c.onSuccess },
      info: { main: c.info, contrastText: c.onInfo },
      background: {
        default: c.frame,
        paper: c.paper,
      },
      text: {
        primary: c.onSurface,
        secondary: c.onSurfaceVariant,
        disabled: alpha(c.onSurface, 0.38),
      },
      divider: c.outlineVariant,
      grey: {
        ...c.neutral,
        A100: c.neutral[100],
        A200: c.neutral[200],
        A400: c.neutral[400],
        A700: c.neutral[700],
      },
      action: {
        active: c.onSurfaceVariant,
        hover: alpha(c.onSurface, 0.08),
        hoverOpacity: 0.08,
        selected: alpha(c.primary, dark ? 0.16 : 0.1),
        selectedOpacity: dark ? 0.16 : 0.1,
        focus: alpha(c.onSurface, 0.1),
        focusOpacity: 0.1,
        disabled: alpha(c.onSurface, 0.38),
        disabledBackground: alpha(c.onSurface, 0.12),
        disabledOpacity: 0.38,
        activatedOpacity: 0.1,
      },
    },
    shape: {
      ...base.shape,
      borderRadius: SHAPE.medium,
    },
    shadows: elevation(mode),
    typography: {
      fontFamily: FONT_STACK,
      // M3 type scale. Headings stay at 400/500 so Chinese text does not turn into blocks.
      // Expressive scale: display/headline sizes with emphasized weights for hierarchy.
      h1: { fontSize: "3.5625rem", lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.02em" },
      h2: { fontSize: "2.8125rem", lineHeight: 1.14, fontWeight: 700, letterSpacing: "-0.015em" },
      h3: { fontSize: "2.25rem", lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.01em" },
      h4: { fontSize: "1.75rem", lineHeight: 1.28, fontWeight: 600 },
      h5: { fontSize: "1.5rem", lineHeight: 1.33, fontWeight: 600 },
      h6: { fontSize: "1.25rem", lineHeight: 1.4, fontWeight: 600 },
      subtitle1: { fontSize: "1rem", lineHeight: 1.5, fontWeight: 500, letterSpacing: "0.01em" },
      subtitle2: { fontSize: "0.875rem", lineHeight: 1.43, fontWeight: 500, letterSpacing: "0.007em" },
      body1: { fontSize: "1rem", lineHeight: 1.5, letterSpacing: "0.01em" },
      body2: { fontSize: "0.875rem", lineHeight: 1.43, letterSpacing: "0.01em" },
      caption: { fontSize: "0.75rem", lineHeight: 1.33, letterSpacing: "0.02em" },
      button: {
        fontSize: "0.875rem",
        lineHeight: 1.43,
        fontWeight: 500,
        letterSpacing: "0.007em",
        textTransform: "none",
      },
      overline: { fontSize: "0.6875rem", lineHeight: 1.45, fontWeight: 500, letterSpacing: "0.045em" },
    },
    transitions: {
      // M3 easing tokens for anything still driven by MUI's own transitions.
      easing: {
        easeInOut: "cubic-bezier(0.2, 0, 0, 1)",
        easeOut: "cubic-bezier(0.05, 0.7, 0.1, 1)",
        easeIn: "cubic-bezier(0.3, 0, 0.8, 0.15)",
        sharp: "cubic-bezier(0.2, 0, 0, 1)",
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            overscrollBehavior: "none",
            fontFeatureSettings: '"tnum" 0',
            WebkitFontSmoothing: "antialiased",
          },
          ":root": {
            "--m3-gap-bg": c.frame,
            "--m3-nav-dir": 1,
            "--m3-primary": c.primary,
            "--m3-on-primary": c.onPrimary,
            "--m3-primary-container": c.primaryContainer,
            "--m3-on-primary-container": c.onPrimaryContainer,
            "--m3-secondary-container": c.secondaryContainer,
            "--m3-on-secondary-container": c.onSecondaryContainer,
            "--m3-tertiary-container": c.tertiaryContainer,
            "--m3-on-tertiary-container": c.onTertiaryContainer,
            "--m3-tertiary": c.tertiary,
            "--m3-secondary": c.secondary,
            "--m3-surface-container-low": c.surfaceContainerLow,
            "--m3-surface-container-highest": c.surfaceContainerHighest,
            "--m3-on-surface-variant": c.onSurfaceVariant,
            "--m3-frame": c.frame,
            "--m3-surface": c.surface,
            "--m3-surface-container": c.surfaceContainer,
            "--m3-surface-container-high": c.surfaceContainerHigh,
            "--m3-on-surface": c.onSurface,
            "--m3-outline-variant": c.outlineVariant,
            "--m3-spring-fast-spatial": spring("fastSpatial").easing,
            "--m3-spring-default-spatial": spatial.easing,
            "--m3-spring-slow-spatial": spring("slowSpatial").easing,
            "--m3-spring-fast-effects": spring("fastEffects").easing,
            "--m3-spring-default-effects": effects.easing,
            colorScheme: mode,
          },
          "@keyframes m3-item-in": {
            from: { opacity: 0, transform: "translateY(18px) scale(0.94)" },
            to: { opacity: 1, transform: "none" },
          },
          "@keyframes m3-rise": {
            from: { opacity: 0, transform: "translateY(32px)" },
            to: { opacity: 1, transform: "none" },
          },
          "@keyframes m3-pop": {
            from: { opacity: 0, transform: "scale(0.6)" },
            to: { opacity: 1, transform: "none" },
          },
          "@keyframes m3-fade": {
            from: { opacity: 0 },
            to: { opacity: 1 },
          },
          "@keyframes m3-spin": {
            from: { transform: "rotate(0deg)" },
            to: { transform: "rotate(360deg)" },
          },
          html: { WebkitTapHighlightColor: "transparent" },
          // Long tokens (URLs, paths, keys) wrap instead of pushing the page sideways.
          code: { overflowWrap: "anywhere" },
          // Page transitions (see pageTransition.ts). Theme reveal: the root snaps and a circle
          // clip is animated from script. Navigation: the frame cross-fades quickly, the page
          // body moves on the shared X axis (direction from html[data-nav-dir]), and the home
          // entry button grows into the sign-in card (container transform, "m3-hero").
          'html[data-nav-dir="back"]': { "--m3-nav-dir": -1 },
          'html[data-vt="theme"]::view-transition-old(root), html[data-vt="theme"]::view-transition-new(root)': {
            animation: "none",
            mixBlendMode: "normal",
          },
          'html[data-vt="theme"] .m3-vt-page, html[data-vt="theme"] .m3-vt-hero': { viewTransitionName: "none" },
          ".m3-vt-page": { viewTransitionName: "m3-page" },
          ".m3-vt-hero": { viewTransitionName: "m3-hero" },
          "::view-transition-old(root)": { animation: "m3-vt-fade-out 140ms cubic-bezier(0.3, 0, 1, 1) both" },
          "::view-transition-new(root)": { animation: "m3-vt-fade-in 220ms cubic-bezier(0, 0, 0, 1) 40ms both" },
          "::view-transition-group(m3-page)": { animationDuration: "0ms" },
          "::view-transition-old(m3-page)": {
            animation: "m3-vt-page-out 160ms cubic-bezier(0.3, 0, 0.8, 0.15) both",
          },
          "::view-transition-new(m3-page)": {
            animation: `m3-vt-page-in ${spatial.duration}ms ${spatial.easing} 60ms both`,
          },
          "::view-transition-group(m3-hero)": {
            animationDuration: `${spring("slowSpatial").duration}ms`,
            animationTimingFunction: spring("slowSpatial").easing,
          },
          "::view-transition-image-pair(m3-hero)": { borderRadius: 32, overflow: "clip" },
          "::view-transition-old(m3-hero)": {
            animation: "m3-vt-fade-out 120ms linear both",
            height: "100%",
            objectFit: "cover",
          },
          "::view-transition-new(m3-hero)": {
            animation: "m3-vt-fade-in 260ms cubic-bezier(0, 0, 0, 1) 90ms both",
            height: "100%",
            objectFit: "cover",
            objectPosition: "top",
          },
          "@keyframes m3-vt-fade-out": { to: { opacity: 0 } },
          "@keyframes m3-vt-fade-in": { from: { opacity: 0 } },
          "@keyframes m3-vt-page-out": {
            to: { opacity: 0, transform: "translateX(calc(var(--m3-nav-dir) * -40px)) scale(0.97)" },
          },
          "@keyframes m3-vt-page-in": {
            from: { opacity: 0, transform: "translateX(calc(var(--m3-nav-dir) * 72px)) scale(0.97)" },
          },
          "::selection": {
            backgroundColor: alpha(c.primary, 0.24),
          },
          "@media (prefers-reduced-motion: reduce)": {
            "*, *::before, *::after": {
              animationDuration: "1ms !important",
              animationIterationCount: "1 !important",
              transitionDuration: "1ms !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            "--m3-gap-bg": c.paper,
          },
          rounded: {
            borderRadius: SHAPE.large,
          },
          outlined: {
            borderColor: c.outlineVariant,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: ({ ownerState }) => ({
            borderRadius: SHAPE.large,
            ...(ownerState.variant !== "outlined" && {
              backgroundColor: c.surfaceContainerLow,
              "--m3-gap-bg": c.surfaceContainerLow,
            }),
          }),
        },
      },
      MuiCardActionArea: {
        styleOverrides: {
          root: {
            transition: springTransition(["background-color"], "fastEffects"),
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: c.frame,
            color: c.onSurface,
            boxShadow: "none",
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: ({ ownerState }) => ({
            ...(ownerState.variant === "temporary" && {
              backgroundColor: c.surfaceContainerLow,
              borderRadius:
                ownerState.anchor === "right"
                  ? `${SHAPE.large}px 0 0 ${SHAPE.large}px`
                  : ownerState.anchor === "bottom"
                    ? `${SHAPE.extraLarge}px ${SHAPE.extraLarge}px 0 0`
                    : `0 ${SHAPE.large}px ${SHAPE.large}px 0`,
            }),
          }),
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: ({ ownerState }) => ({
            ...(!ownerState.invisible && {
              backgroundColor: alpha(dark ? "#000" : c.scrim, dark ? 0.6 : 0.32),
            }),
          }),
        },
      },
      MuiTooltip: {
        defaultProps: {
          enterDelay: 500,
        },
        styleOverrides: {
          tooltip: {
            backgroundColor: c.inverseSurface,
            color: c.inverseOnSurface,
            borderRadius: SHAPE.extraSmall,
            fontSize: "0.75rem",
            lineHeight: 1.33,
            padding: "6px 8px",
            fontWeight: 400,
          },
          arrow: {
            color: c.inverseSurface,
          },
        },
      },
      MuiButtonBase: {
        defaultProps: {
          disableTouchRipple: false,
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: ({ ownerState }) => {
            const size = ownerState.size ?? "medium";
            const h = size === "small" ? 32 : size === "large" ? 48 : 40;
            const pressed = size === "small" ? SHAPE.small : size === "large" ? SHAPE.large : SHAPE.medium;
            return {
              textTransform: "none",
              minHeight: h,
              paddingLeft: size === "small" ? 12 : size === "large" ? 24 : 16,
              paddingRight: size === "small" ? 12 : size === "large" ? 24 : 16,
              fontWeight: 500,
              ...pressMorph(h / 2, pressed),
              ...(ownerState.variant === "text" && {
                paddingLeft: size === "small" ? 10 : 12,
                paddingRight: size === "small" ? 10 : 12,
              }),
            };
          },
          outlined: ({ ownerState }) => ({
            ...((ownerState.color === "inherit" || ownerState.color === undefined) && {
              borderColor: c.outlineVariant,
            }),
          }),
          containedPrimary: {
            "&:hover": {
              backgroundColor: c.primary,
              boxShadow: "none",
              filter: dark ? "brightness(1.08)" : "brightness(1.1)",
            },
          },
        },
      },
      MuiButtonGroup: {
        styleOverrides: {
          root: {
            borderRadius: 20,
          },
          grouped: {
            borderRadius: SHAPE.small,
            "&:first-of-type": {
              borderTopLeftRadius: 20,
              borderBottomLeftRadius: 20,
            },
            "&:last-of-type": {
              borderTopRightRadius: 20,
              borderBottomRightRadius: 20,
            },
            "&:active": {
              borderRadius: SHAPE.small,
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: ({ ownerState }) => {
            const size = ownerState.size ?? "medium";
            const half = size === "small" ? 15 : size === "large" ? 24 : 20;
            const pressed = size === "small" ? SHAPE.small : SHAPE.medium;
            return {
              ...pressMorph(half, pressed),
            };
          },
        },
      },
      MuiFab: {
        styleOverrides: {
          root: ({ ownerState }) => {
            const size = ownerState.size ?? "large";
            const r = size === "small" ? SHAPE.medium : SHAPE.large;
            return {
              ...(ownerState.variant !== "extended" ? pressMorph(r, r - 4) : pressMorph(SHAPE.large, SHAPE.medium)),
              boxShadow: elevation(mode)[3],
              "&:active": {
                borderRadius: ownerState.variant !== "extended" ? r - 4 : SHAPE.medium,
                boxShadow: elevation(mode)[3],
              },
            };
          },
          primary: {
            backgroundColor: c.primaryContainer,
            color: c.onPrimaryContainer,
            "&:hover": {
              backgroundColor: c.primaryContainer,
              filter: dark ? "brightness(1.12)" : "brightness(0.96)",
            },
          },
        },
      },
      // M3 Expressive buttons used as toggles (m3.material.io/components/button-groups).
      // Unselected: tonal surface, no outline. Selected: primary fill. A lone toggle is a pill;
      // inside a group the segments connect (see MuiToggleButtonGroup). Corners ride the fast
      // spatial spring, colours the effects spring.
      MuiToggleButton: {
        styleOverrides: {
          root: ({ ownerState }) => {
            const h = ownerState.size === "small" ? 36 : ownerState.size === "large" ? 56 : 44;
            return {
              textTransform: "none",
              fontWeight: 500,
              minHeight: h,
              paddingTop: 0,
              paddingBottom: 0,
              paddingLeft: ownerState.size === "small" ? 12 : 16,
              paddingRight: ownerState.size === "small" ? 12 : 16,
              gap: 8,
              color: c.onSurfaceVariant,
              backgroundColor: c.surfaceContainerHigh,
              border: "none",
              borderRadius: PILL(h),
              transition: [
                springTransition(["border-radius"], "fastSpatial"),
                springTransition(["background-color", "color"], "fastEffects"),
              ].join(", "),
              "& .MuiSvgIcon-root": { transition: springTransition(["transform"], "fastSpatial") },
              "&:hover": {
                backgroundColor: c.surfaceContainerHighest,
                color: c.onSurface,
              },
              "&:active": { borderRadius: SHAPE.medium },
              "&.Mui-selected": {
                backgroundColor: c.primary,
                color: c.onPrimary,
                borderRadius: SHAPE.medium,
                "&:hover": {
                  backgroundColor: c.primary,
                  filter: dark ? "brightness(1.08)" : "brightness(1.1)",
                },
                "& .MuiSvgIcon-root": { transform: "scale(1.06)" },
              },
              "&.Mui-disabled": {
                border: "none",
                backgroundColor: alpha(c.onSurface, 0.1),
              },
              "&.Mui-focusVisible": { outline: `2px solid ${c.secondary}`, outlineOffset: 2 },
            };
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            gap: 2,
          },
          // Connected button group: outer corners round, inner corners small; the selected
          // segment fills with primary and springs into a full pill; a pressed segment squeezes.
          grouped: ({ ownerState }) => {
            const h = ownerState.size === "small" ? 36 : ownerState.size === "large" ? 56 : 44;
            const r = PILL(h);
            const v = ownerState.orientation === "vertical";
            const inner = SHAPE.small;
            return {
              border: "none",
              margin: 0,
              borderRadius: inner,
              "&.MuiToggleButtonGroup-firstButton": v
                ? { borderRadius: `${r}px ${r}px ${inner}px ${inner}px` }
                : { borderRadius: `${r}px ${inner}px ${inner}px ${r}px` },
              "&.MuiToggleButtonGroup-middleButton": {
                borderRadius: inner,
                marginLeft: 0,
                marginTop: 0,
                borderLeft: "none",
                borderTop: "none",
              },
              "&.MuiToggleButtonGroup-lastButton": {
                ...(v
                  ? { borderRadius: `${inner}px ${inner}px ${r}px ${r}px` }
                  : { borderRadius: `${inner}px ${r}px ${r}px ${inner}px` }),
                marginLeft: 0,
                marginTop: 0,
                borderLeft: "none",
                borderTop: "none",
              },
              "&.Mui-selected": {
                borderRadius: r,
              },
              "&:active": {
                borderRadius: SHAPE.extraSmall,
              },
              "&.Mui-selected:active": {
                borderRadius: r - 6,
              },
            };
          },
        },
      },
      MuiAlert: {
        defaultProps: {
          iconMapping: {
            warning: <Warning color={"inherit"} />,
          },
        },
        styleOverrides: {
          root: {
            borderRadius: SHAPE.medium,
          },
          standardInfo: {
            backgroundColor: c.secondaryContainer,
            color: c.onSecondaryContainer,
            "& .MuiAlert-icon": { color: c.onSecondaryContainer },
          },
          standardSuccess: {
            backgroundColor: c.successContainer,
            color: c.onSuccessContainer,
            "& .MuiAlert-icon": { color: c.onSuccessContainer },
          },
          standardWarning: {
            backgroundColor: c.warningContainer,
            color: c.onWarningContainer,
            "& .MuiAlert-icon": { color: c.onWarningContainer },
          },
          standardError: {
            backgroundColor: c.errorContainer,
            color: c.onErrorContainer,
            "& .MuiAlert-icon": { color: c.onErrorContainer },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: SHAPE.medium,
            transition: [
              springTransition(["border-radius"], "fastSpatial"),
              springTransition(["background-color", "color"], "fastEffects"),
            ].join(", "),
            "&.Mui-selected": {
              backgroundColor: c.secondaryContainer,
              color: c.onSecondaryContainer,
              borderRadius: 28,
              "& .MuiListItemIcon-root": { color: c.onSecondaryContainer },
              "&:hover": {
                backgroundColor: alpha(c.secondaryContainer, 0.85),
              },
            },
          },
        },
      },
      // Any remaining MUI Tabs render as an M3 Expressive connected button group, the same
      // shape language as ResponsiveTabs: segments 2dp apart, round outer corners, small inner
      // corners, the selected segment filled with primary and morphed into a pill.
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 500,
            minHeight: 40,
            minWidth: 0,
            height: 40,
            borderRadius: SHAPE.small,
            paddingLeft: 18,
            paddingRight: 18,
            backgroundColor: c.surfaceContainerHigh,
            color: c.onSurfaceVariant,
            opacity: 1,
            transition: [
              springTransition(["border-radius"], "fastSpatial"),
              springTransition(["background-color", "color"], "fastEffects"),
            ].join(", "),
            "&:first-of-type": { borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
            "&:last-of-type": { borderTopRightRadius: 20, borderBottomRightRadius: 20 },
            "&:hover": { backgroundColor: c.surfaceContainerHighest, color: c.onSurface },
            "&.Mui-selected": {
              backgroundColor: c.primary,
              color: c.onPrimary,
              fontWeight: 600,
              borderRadius: 20,
            },
            "&:active": { borderRadius: SHAPE.extraSmall },
            "&.Mui-selected:active": { borderRadius: 14 },
            "&.Mui-focusVisible": { outline: `2px solid ${c.secondary}`, outlineOffset: 2 },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: 44,
          },
          scroller: {
            padding: "2px 0",
            scrollbarWidth: "none",
            "&::-webkit-scrollbar": { display: "none" },
          },
          flexContainer: {
            gap: 2,
          },
          indicator: {
            display: "none",
          },
        },
      },
      MuiSkeleton: {
        defaultProps: {
          animation: "wave",
        },
        styleOverrides: {
          root: {
            backgroundColor: alpha(c.onSurface, 0.08),
          },
          rounded: {
            borderRadius: SHAPE.small,
          },
        },
      },
      MuiPopover: {
        defaultProps: {
          TransitionComponent: SpringGrowTransition,
        },
        styleOverrides: {
          paper: {
            borderRadius: SHAPE.large,
            backgroundColor: c.surfaceContainer,
            "--m3-gap-bg": c.surfaceContainer,
            // Phones: same anchored popover as desktop, kept inside the screen.
            ...(compact && { maxWidth: "calc(100vw - 24px)" }),
          },
        },
      },
      // M3 Expressive vertical menu: rounded container on surface-container-low, items inset
      // 4dp with their own rounded shape; the hovered / pressed item morphs toward a pill and
      // the selected item takes tertiary-container (m3.material.io/components/menus/specs).
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: SHAPE.large,
            backgroundColor: dark ? c.surfaceContainer : c.surfaceContainerLow,
            "--m3-gap-bg": dark ? c.surfaceContainer : c.surfaceContainerLow,
            border: `1px solid ${alpha(c.outlineVariant, dark ? 0.5 : 0.6)}`,
            boxShadow: elevation(mode)[4],
            overflow: "hidden auto",
            minWidth: 180,
            ...(compact && { maxWidth: "calc(100vw - 24px)", minWidth: 200 }),
          },
          list: {
            padding: "4px 0",
          },
        },
        defaultProps: {
          TransitionComponent: SpringGrowTransition,
          slotProps: {
            paper: {
              elevation: 3,
            },
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: SHAPE.medium,
            // Items sit edge to edge (no vertical gap) so a menu reads as one list, not a stack of rows.
            margin: "0 4px",
            paddingLeft: 12,
            paddingRight: 12,
            minHeight: compact ? 44 : 40,
            gap: 0,
            ...(compact && { fontSize: "0.9375rem" }),
            "& .MuiListItemIcon-root": {
              color: c.onSurfaceVariant,
              minWidth: 36,
              transition: springTransition(["color", "transform"], "fastEffects"),
            },
            transition: [
              springTransition(["border-radius"], "fastSpatial"),
              springTransition(["background-color", "color"], "fastEffects"),
            ].join(", "),
            "&:hover, &.Mui-focusVisible": {
              borderRadius: SHAPE.largeIncreased,
              backgroundColor: alpha(c.onSurface, 0.08),
            },
            "&:active": {
              borderRadius: compact ? 22 : 20,
              backgroundColor: alpha(c.onSurface, 0.12),
            },
            "&.Mui-selected": {
              backgroundColor: c.tertiaryContainer,
              color: c.onTertiaryContainer,
              borderRadius: compact ? 22 : 20,
              "& .MuiListItemIcon-root": { color: c.onTertiaryContainer },
              "&:hover": {
                backgroundColor: alpha(c.tertiaryContainer, 0.85),
              },
              "&.Mui-focusVisible": {
                backgroundColor: alpha(c.tertiaryContainer, 0.85),
              },
            },
            "&.MuiMenuItem-dense": {
              minHeight: compact ? 40 : 36,
              paddingTop: 0,
              paddingBottom: 0,
            },
          },
        },
      },
      MuiDialog: {
        defaultProps: {
          TransitionComponent: SpringPopTransition,
        },
        styleOverrides: {
          paper: ({ ownerState }) => ({
            backgroundColor: c.surfaceContainerHigh,
            "--m3-gap-bg": c.surfaceContainerHigh,
            ...(!ownerState.fullScreen && { borderRadius: SHAPE.extraLarge }),
            // Phones: the same centered dialog as desktop, just with 16dp side margins.
            ...(compact &&
              !ownerState.fullScreen && {
                margin: 16,
                width: "calc(100% - 32px)",
                maxWidth: "calc(100% - 32px) !important",
                maxHeight: "calc(100% - 48px)",
              }),
          }),
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            fontSize: "1.375rem",
            lineHeight: 1.36,
            fontWeight: 500,
            paddingTop: 20,
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            paddingTop: 0,
          },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: "8px 20px 20px",
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: SHAPE.small,
            fontWeight: 500,
            transition: [
              springTransition(["border-radius"], "fastSpatial"),
              springTransition(["background-color", "color", "border-color"], "fastEffects"),
            ].join(", "),
          },
          outlined: {
            borderColor: c.outlineVariant,
          },
          filled: ({ ownerState }) => ({
            ...((ownerState.color === "default" || !ownerState.color) && {
              backgroundColor: c.surfaceContainerHigh,
              color: c.onSurfaceVariant,
            }),
          }),
          clickable: {
            "&:active": {
              borderRadius: SHAPE.medium,
              boxShadow: "none",
            },
          },
        },
      },
      MuiFilledInput: {
        styleOverrides: {
          root: {
            backgroundColor: c.surfaceContainerHighest,
            borderRadius: `${SHAPE.medium}px ${SHAPE.medium}px ${SHAPE.extraSmall}px ${SHAPE.extraSmall}px`,
            "&::before": {
              borderBottom: "none",
            },
            "&:hover:not(.Mui-disabled, .Mui-error):before": {
              borderBottom: "none",
            },
            "&::after": {
              borderBottomWidth: 2,
              left: 4,
              right: 4,
            },
            "&:hover": {
              backgroundColor: alpha(c.surfaceContainerHighest, 0.85),
            },
            "&.Mui-focused": {
              backgroundColor: c.surfaceContainerHighest,
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: SHAPE.medium,
            "&:hover:not(.Mui-focused, .Mui-disabled, .Mui-error) .MuiOutlinedInput-notchedOutline": {
              borderColor: c.onSurface,
            },
          },
          notchedOutline: {
            borderColor: c.outline,
            transition: springTransition(["border-color"], "fastEffects"),
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            "&.Mui-focused": {
              color: c.primary,
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: ({ ownerState }) => {
            const small = ownerState.size === "small";
            const w = small ? 40 : 52;
            const h = small ? 24 : 32;
            const thumbOff = small ? 12 : 16;
            const thumbOn = small ? 18 : 24;
            const thumbPress = small ? 20 : 28;
            const travel = w - h;
            return {
              width: w + 8,
              height: h + 8,
              padding: 4,
              overflow: "visible",
              "& .MuiSwitch-switchBase": {
                padding: 0,
                top: 4,
                left: 4,
                width: h,
                height: h,
                transition: springTransition(["transform"], "fastSpatial"),
                "&:hover": {
                  backgroundColor: alpha(c.onSurface, 0.08),
                },
                "& .MuiSwitch-thumb": {
                  width: thumbOff,
                  height: thumbOff,
                  boxShadow: "none",
                  backgroundColor: c.outline,
                  backgroundRepeat: "no-repeat",
                  backgroundPosition: "center",
                  backgroundSize: "0%",
                  transition: [
                    springTransition(["width", "height"], "fastSpatial"),
                    springTransition(["background-color", "background-size"], "fastEffects"),
                  ].join(", "),
                },
                "&:active .MuiSwitch-thumb": {
                  width: thumbPress,
                  height: thumbPress,
                },
                "&.Mui-checked": {
                  transform: `translateX(${travel}px)`,
                  color: c.onPrimary,
                  "&:hover": {
                    backgroundColor: alpha(c.primary, 0.08),
                  },
                  "& .MuiSwitch-thumb": {
                    width: thumbOn,
                    height: thumbOn,
                    backgroundColor: c.onPrimary,
                    backgroundImage: checkIcon(c.onPrimaryContainer),
                    backgroundSize: "66%",
                  },
                  "&:active .MuiSwitch-thumb": {
                    width: thumbPress,
                    height: thumbPress,
                  },
                  "& + .MuiSwitch-track": {
                    opacity: 1,
                    backgroundColor: c.primary,
                    borderColor: c.primary,
                  },
                  "&.Mui-disabled + .MuiSwitch-track": {
                    opacity: 0.12,
                  },
                },
                "&.Mui-disabled": {
                  "& .MuiSwitch-thumb": {
                    opacity: 0.38,
                  },
                  "& + .MuiSwitch-track": {
                    opacity: 0.12,
                  },
                },
              },
              "& .MuiSwitch-track": {
                borderRadius: h / 2,
                opacity: 1,
                boxSizing: "border-box",
                backgroundColor: c.surfaceContainerHighest,
                border: `2px solid ${c.outline}`,
                transition: springTransition(["background-color", "border-color"], "fastEffects"),
              },
            };
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            color: c.onSurfaceVariant,
          },
        },
      },
      MuiRadio: {
        styleOverrides: {
          root: {
            color: c.onSurfaceVariant,
          },
        },
      },
      // M3 Expressive linear progress: rounded 4dp indicator, a 4dp gap where the indicator
      // meets the track, and a stop dot at the end of the track. The gap is painted with the
      // container colour, which every M3 surface publishes as --m3-gap-bg.
      MuiLinearProgress: {
        styleOverrides: {
          root: ({ ownerState }) => ({
            height: 4,
            borderRadius: 2,
            overflow: "hidden",
            ...((ownerState.color === "primary" || !ownerState.color) && {
              backgroundColor: c.secondaryContainer,
            }),
            ...(ownerState.variant !== "indeterminate" &&
              ownerState.variant !== "query" && {
                "&::after": {
                  content: '""',
                  position: "absolute",
                  right: 0,
                  top: 0,
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: ownerState.color === "primary" || !ownerState.color ? c.primary : "currentColor",
                },
              }),
          }),
          bar: {
            borderRadius: 2,
            boxShadow: `4px 0 0 0 var(--m3-gap-bg, ${c.surface})`,
          },
          bar1Determinate: {
            transition: springTransition(["transform"], "defaultSpatial"),
          },
        },
      },
      MuiCircularProgress: {
        styleOverrides: {
          circle: {
            strokeLinecap: "round",
          },
        },
      },
      // M3 Expressive slider (m3.material.io/components/sliders/specs): a 16dp track, a 4dp
      // bar handle with a 6dp gap on both sides, a stop dot at the end of the inactive track.
      // Pressing narrows the handle; the value label is an inverse-surface pill.
      MuiSlider: {
        styleOverrides: {
          root: ({ ownerState }) => {
            const v = ownerState.orientation === "vertical";
            const color = ownerState.color && ownerState.color !== "primary" ? undefined : c.primary;
            return {
              ...(v ? { width: 16, padding: "0 14px" } : { height: 16, padding: "14px 0" }),
              borderRadius: 8,
              "& .MuiSlider-rail": {
                backgroundColor: c.secondaryContainer,
                opacity: 1,
                borderRadius: 8,
                "&::after": {
                  content: '""',
                  position: "absolute",
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color ?? "currentColor",
                  ...(v
                    ? { top: 6, left: "50%", transform: "translateX(-50%)" }
                    : { right: 6, top: "50%", transform: "translateY(-50%)" }),
                },
              },
              "& .MuiSlider-track": {
                border: "none",
                borderRadius: 8,
                ...(color && { backgroundColor: color }),
              },
              "& .MuiSlider-thumb": {
                ...(v ? { width: 44, height: 4 } : { width: 4, height: 44 }),
                borderRadius: 2,
                ...(color && { backgroundColor: color }),
                boxShadow: `0 0 0 6px var(--m3-gap-bg, ${c.surface})`,
                transition: [
                  springTransition(["width", "height"], "fastSpatial"),
                  springTransition(["box-shadow"], "fastEffects"),
                ].join(", "),
                "&::before": { boxShadow: "none" },
                "&:hover, &.Mui-focusVisible": {
                  boxShadow: `0 0 0 6px var(--m3-gap-bg, ${c.surface})`,
                },
                "&.Mui-active": {
                  ...(v ? { height: 2 } : { width: 2 }),
                  boxShadow: `0 0 0 7px var(--m3-gap-bg, ${c.surface})`,
                },
                "&.Mui-focusVisible": {
                  outline: `2px solid ${c.secondary}`,
                  outlineOffset: 8,
                },
              },
              "& .MuiSlider-mark": {
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: c.onSecondaryContainer,
                opacity: 0.6,
                "&.MuiSlider-markActive": { backgroundColor: c.onPrimary, opacity: 0.8 },
              },
              "& .MuiSlider-valueLabel": {
                backgroundColor: c.inverseSurface,
                color: c.inverseOnSurface,
                borderRadius: 16,
                padding: "6px 12px",
                fontSize: "0.875rem",
                fontWeight: 500,
                lineHeight: 1.43,
                "&::before": { display: "none" },
              },
              "&.Mui-disabled": {
                "& .MuiSlider-track, & .MuiSlider-thumb": { backgroundColor: alpha(c.onSurface, 0.38) },
                "& .MuiSlider-rail": { backgroundColor: alpha(c.onSurface, 0.12) },
              },
            };
          },
        },
      },
      // Expressive list of sections: each accordion is its own rounded tonal container with a
      // 4dp gap; the open one takes a larger corner so it reads as lifted from the group.
      MuiAccordion: {
        defaultProps: { disableGutters: true, elevation: 0 },
        styleOverrides: {
          root: {
            backgroundColor: c.surfaceContainerLow,
            border: "none",
            boxShadow: "none",
            borderRadius: SHAPE.medium,
            marginBottom: 4,
            overflow: "hidden",
            transition: springTransition(["border-radius", "margin"], "defaultSpatial"),
            "&:first-of-type": { borderTopLeftRadius: SHAPE.extraLarge, borderTopRightRadius: SHAPE.extraLarge },
            "&:last-of-type": {
              borderBottomLeftRadius: SHAPE.extraLarge,
              borderBottomRightRadius: SHAPE.extraLarge,
              marginBottom: 0,
            },
            "&::before": { display: "none" },
            "&.Mui-expanded": {
              borderRadius: SHAPE.extraLarge,
              backgroundColor: c.surfaceContainer,
              margin: "8px 0",
              "&:first-of-type": { marginTop: 0 },
              "&:last-of-type": { marginBottom: 0 },
            },
          },
        },
      },
      MuiAccordionSummary: {
        styleOverrides: {
          root: { minHeight: 56, paddingLeft: 20, paddingRight: 16 },
        },
      },
      MuiFormControlLabel: {
        styleOverrides: {
          root: {
            // The M3 switch is drawn with 4px padding instead of MUI's 12px; pull it in by the
            // matching amount so its track lines up with the text column instead of overhanging.
            "&:has(> .MuiSwitch-root)": { marginLeft: -4 },
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            borderColor: c.outlineVariant,
          },
        },
      },
      // M3 Expressive segmented list as a table: the container is one tonal surface, every row
      // is its own segment 2dp apart, the first and last rows carry the large corners, and the
      // header sits on the container as plain label text. Hover and selection change the whole
      // row's tone; cell inputs are filled fields instead of outlined boxes.
      MuiTableContainer: {
        styleOverrides: {
          root: {
            overflowX: "auto",
            borderRadius: SHAPE.extraLarge,
            backgroundColor: c.surfaceContainerLow,
            padding: 4,
            "--m3-gap-bg": c.surfaceContainerLowest,
            WebkitOverflowScrolling: "touch",
            scrollbarWidth: "thin",
            scrollbarColor: `${alpha(c.onSurfaceVariant, 0.32)} transparent`,
            "&::-webkit-scrollbar": { width: 8, height: 8 },
            "&::-webkit-scrollbar-thumb": {
              backgroundColor: alpha(c.onSurfaceVariant, 0.32),
              borderRadius: 4,
              border: "2px solid transparent",
              backgroundClip: "content-box",
            },
            "&::-webkit-scrollbar-track": { background: "transparent" },
            ...(compact && { "& > .MuiTable-root": { minWidth: 600 } }),
          },
        },
      },
      MuiTable: {
        styleOverrides: {
          root: {
            borderCollapse: "separate",
            borderSpacing: "0 2px",
            marginTop: -2,
            marginBottom: -2,
          },
          stickyHeader: {
            "& .MuiTableCell-stickyHeader": {
              backgroundColor: c.surfaceContainerLow,
            },
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            "& > .MuiTableCell-body": {
              transition: springTransition(["background-color"], "defaultEffects"),
            },
            "&.MuiTableRow-hover:hover > .MuiTableCell-body": {
              backgroundColor: c.surfaceContainerHigh,
            },
            "&.Mui-selected > .MuiTableCell-body, &.Mui-selected:hover > .MuiTableCell-body": {
              backgroundColor: c.secondaryContainer,
              color: c.onSecondaryContainer,
            },
            "&.Mui-selected": { backgroundColor: "transparent" },
            "&.MuiTableRow-hover:hover": { backgroundColor: "transparent" },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: "none",
          },
          head: {
            fontWeight: 600,
            fontSize: "0.8125rem",
            letterSpacing: "0.01em",
            color: c.onSurfaceVariant,
            backgroundColor: "transparent",
            paddingTop: 10,
            paddingBottom: 8,
          },
          body: {
            backgroundColor: c.surfaceContainerLowest,
            "&:first-of-type": { borderTopLeftRadius: SHAPE.extraSmall, borderBottomLeftRadius: SHAPE.extraSmall },
            "&:last-of-type": { borderTopRightRadius: SHAPE.extraSmall, borderBottomRightRadius: SHAPE.extraSmall },
            ".MuiTableBody-root > .MuiTableRow-root:first-of-type > &:first-of-type": {
              borderTopLeftRadius: SHAPE.largeIncreased,
            },
            ".MuiTableBody-root > .MuiTableRow-root:first-of-type > &:last-of-type": {
              borderTopRightRadius: SHAPE.largeIncreased,
            },
            ".MuiTableBody-root > .MuiTableRow-root:last-of-type > &:first-of-type": {
              borderBottomLeftRadius: SHAPE.largeIncreased,
            },
            ".MuiTableBody-root > .MuiTableRow-root:last-of-type > &:last-of-type": {
              borderBottomRightRadius: SHAPE.largeIncreased,
            },
            // Inputs inside a row: filled tonal fields with no outline until focused.
            "& .MuiOutlinedInput-root": {
              backgroundColor: c.surfaceContainerHigh,
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "transparent" },
              "&:hover:not(.Mui-focused, .Mui-disabled, .Mui-error) .MuiOutlinedInput-notchedOutline": {
                borderColor: "transparent",
              },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: c.primary },
              "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: c.error },
              "&.Mui-disabled": { backgroundColor: alpha(c.onSurface, 0.04) },
            },
          },
          footer: {
            borderBottom: "none",
          },
        },
      },
      MuiBadge: {
        styleOverrides: {
          badge: {
            fontWeight: 500,
          },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            backgroundColor: c.inverseSurface,
            color: c.inverseOnSurface,
            borderRadius: SHAPE.medium,
          },
        },
      },
    } as ThemeOptions["components"],
  };
};
