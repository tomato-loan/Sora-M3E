import { ThemeOptions } from "@mui/material/styles/createTheme";
import { useMemo } from "react";
import { useAppSelector } from "../redux/hooks.ts";

interface SingleThemeOption {
  light: ThemeOptions;
  dark?: ThemeOptions;
}

// Seed color of the admin-configured site theme (Settings > Appearance in the dashboard),
// honoring the user's preferred site theme from the old picker. Undefined when no theme is set.
export const pickSiteTheme = (
  themes: string | undefined,
  preferredTheme?: string,
  defaultTheme?: string,
): SingleThemeOption | undefined => {
  if (!themes) return undefined;
  try {
    const opts = JSON.parse(themes) as Record<string, SingleThemeOption>;
    let cfg: SingleThemeOption | undefined;
    if (defaultTheme && opts[defaultTheme]) cfg = opts[defaultTheme];
    if (preferredTheme && opts[preferredTheme]) cfg = opts[preferredTheme];
    if (!cfg?.light) cfg = Object.values(opts)[0];
    return cfg;
  } catch {
    return undefined;
  }
};

export const seedFromThemeOptions = (opt?: ThemeOptions): string | undefined => {
  const p = opt?.palette?.primary as any;
  const main = p?.main;
  return typeof main === "string" && /^#[0-9a-f]{3,6}$/i.test(main) ? main : undefined;
};

export const useSiteSeed = () => {
  const themes = useAppSelector((state) => state.siteConfig.basic.config.themes);
  const defaultTheme = useAppSelector((state) => state.siteConfig.basic.config.default_theme);
  const preferredTheme = useAppSelector((state) => state.globalState.preferredTheme);
  return useMemo(() => {
    const cfg = pickSiteTheme(themes, preferredTheme, defaultTheme);
    return seedFromThemeOptions(cfg?.light);
  }, [themes, preferredTheme, defaultTheme]);
};
