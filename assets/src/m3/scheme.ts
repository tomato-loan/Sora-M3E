import {
  argbFromHex,
  Blend,
  Hct,
  hexFromArgb,
  MaterialDynamicColors,
  SchemeNeutral,
  SchemeTonalSpot,
  TonalPalette,
} from "@material/material-color-utilities";

// Accent seeds the user can pick from. Default is 霜蓝 (frost blue).
// 霜蓝 #6E9FC9 sits at hue ~246 in HCT (chroma ~35, tone ~64): cool and icy, but with enough
// chroma that the tonal-spot primary (tone 40) still reads as a real blue and passes 4.5:1
// on white. No purple on purpose.
export interface AccentOption {
  key: string;
  label: string; // zh-CN label, short and plain
  labelEn: string;
  seed: string;
}

export const ACCENTS: AccentOption[] = [
  { key: "frost", label: "霜蓝", labelEn: "Frost", seed: "#6E9FC9" },
  { key: "pine", label: "松绿", labelEn: "Pine", seed: "#4E8A78" },
  { key: "moss", label: "苔绿", labelEn: "Moss", seed: "#7F8F4E" },
  { key: "apricot", label: "杏黄", labelEn: "Apricot", seed: "#C98A4B" },
  { key: "begonia", label: "海棠", labelEn: "Begonia", seed: "#C2677A" },
  { key: "slate", label: "岩灰", labelEn: "Slate", seed: "#76818C" },
];

export const DEFAULT_ACCENT = "frost";
export const SITE_ACCENT = "site";

export type M3Mode = "light" | "dark";

export interface M3Colors {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
  scrim: string;
  // App-level roles
  frame: string; // app frame behind the content panes (top bar, side nav)
  paper: string; // main content pane
  success: string;
  onSuccess: string;
  successContainer: string;
  onSuccessContainer: string;
  warning: string;
  onWarning: string;
  warningContainer: string;
  onWarningContainer: string;
  info: string;
  onInfo: string;
  neutral: Record<number, string>;
}

const roles: (keyof typeof MaterialDynamicColors & keyof M3Colors)[] = [
  "primary",
  "onPrimary",
  "primaryContainer",
  "onPrimaryContainer",
  "secondary",
  "onSecondary",
  "secondaryContainer",
  "onSecondaryContainer",
  "tertiary",
  "onTertiary",
  "tertiaryContainer",
  "onTertiaryContainer",
  "error",
  "onError",
  "errorContainer",
  "onErrorContainer",
  "surface",
  "surfaceDim",
  "surfaceBright",
  "surfaceContainerLowest",
  "surfaceContainerLow",
  "surfaceContainer",
  "surfaceContainerHigh",
  "surfaceContainerHighest",
  "onSurface",
  "onSurfaceVariant",
  "outline",
  "outlineVariant",
  "inverseSurface",
  "inverseOnSurface",
  "inversePrimary",
  "scrim",
];

const cache = new Map<string, M3Colors>();

const normalizeHex = (seed: string) => {
  try {
    const hex = seed.trim();
    if (/^#?[0-9a-f]{6}$/i.test(hex)) return hex.startsWith("#") ? hex : "#" + hex;
    if (/^#?[0-9a-f]{3}$/i.test(hex)) {
      const h = hex.replace("#", "");
      return "#" + h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
  } catch {
    // ignore
  }
  return ACCENTS[0].seed;
};

export const generateColors = (seedHex: string, mode: M3Mode): M3Colors => {
  const seed = normalizeHex(seedHex);
  const key = seed + mode;
  const hit = cache.get(key);
  if (hit) return hit;

  const sourceArgb = argbFromHex(seed);
  const dark = mode === "dark";
  const hct = Hct.fromInt(sourceArgb);
  // Tonal spot pins primary chroma at 36, which would turn a grey seed (岩灰) into plain blue.
  // Low-chroma seeds use the neutral variant so they stay grey.
  const scheme = hct.chroma < 16 ? new SchemeNeutral(hct, dark, 0) : new SchemeTonalSpot(hct, dark, 0);
  const out = {} as M3Colors;
  for (const r of roles) {
    // @ts-ignore dynamic access of DynamicColor
    out[r] = hexFromArgb(MaterialDynamicColors[r].getArgb(scheme));
  }

  const n = scheme.neutralPalette;
  // Tonal spot puts tertiary 60 degrees round the wheel, which lands on lavender for the
  // blue seeds. Turn it the other way when it falls in the purple band.
  {
    const th = Hct.fromInt(scheme.tertiaryPalette.tone(40)).hue;
    if (th > 262 && th < 338) {
      const tp = TonalPalette.fromHueAndChroma((hct.hue + 300) % 360, Math.max(16, scheme.tertiaryPalette.chroma));
      const t = (v: number) => hexFromArgb(tp.tone(v));
      out.tertiary = t(dark ? 80 : 40);
      out.onTertiary = t(dark ? 20 : 100);
      out.tertiaryContainer = t(dark ? 30 : 90);
      out.onTertiaryContainer = t(dark ? 90 : 10);
    }
  }
  const tone = (p: TonalPalette, t: number) => hexFromArgb(p.tone(t));

  if (dark) {
    // Deep black: true black base for OLED screens, containers step up in small tinted tones
    // so panes, menus and dialogs still separate without shadows.
    out.surface = "#000000";
    out.surfaceDim = "#000000";
    out.surfaceContainerLowest = "#000000";
    out.surfaceContainerLow = tone(n, 4);
    out.surfaceContainer = tone(n, 12);
    out.surfaceContainerHigh = tone(n, 15);
    out.surfaceContainerHighest = tone(n, 20);
    out.surfaceBright = tone(n, 24);
    out.frame = "#000000";
    out.paper = tone(n, 6);
  } else {
    out.surfaceContainerLowest = "#FFFFFF";
    out.frame = tone(n, 96);
    out.paper = "#FFFFFF";
  }

  // Semantic colors, harmonized toward the seed so they sit in the same family.
  const semantic = (hex: string) => TonalPalette.fromInt(Blend.harmonize(argbFromHex(hex), sourceArgb));
  const green = semantic("#2E7D4F");
  const amber = semantic("#B8860B");
  const blue = semantic("#2F6FB5");
  out.success = tone(green, dark ? 80 : 40);
  out.onSuccess = tone(green, dark ? 20 : 100);
  out.successContainer = tone(green, dark ? 30 : 90);
  out.onSuccessContainer = tone(green, dark ? 90 : 10);
  out.warning = tone(amber, dark ? 80 : 50);
  out.onWarning = tone(amber, dark ? 20 : 100);
  out.warningContainer = tone(amber, dark ? 30 : 90);
  out.onWarningContainer = tone(amber, dark ? 90 : 10);
  out.info = tone(blue, dark ? 80 : 40);
  out.onInfo = tone(blue, dark ? 20 : 100);

  const neutral: Record<number, string> = {};
  // Tinted neutral replacements for MUI grey[50..900]. In dark mode the app uses grey[900]
  // for raised items (file cards, chips) on the content pane, so it maps to a container tone
  // above the pane. The app frame itself reads theme.m3.frame directly.
  const lightTones: Record<number, number> = {
    50: 98,
    100: 96,
    200: 92,
    300: 87,
    400: 74,
    500: 60,
    600: 46,
    700: 36,
    800: 22,
    900: 12,
  };
  const darkTones: Record<number, number> = {
    50: 98,
    100: 94,
    200: 88,
    300: 80,
    400: 64,
    500: 50,
    600: 34,
    700: 24,
    800: 17,
    900: 12,
  };
  const map = dark ? darkTones : lightTones;
  for (const k of Object.keys(map)) {
    const kk = Number(k);
    neutral[kk] = map[kk] === 0 ? "#000000" : tone(n, map[kk]);
  }
  neutral[100] = dark ? neutral[100] : out.frame;
  out.neutral = neutral;

  cache.set(key, out);
  return out;
};
