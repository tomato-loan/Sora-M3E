import { CheckRounded, PaletteOutlined } from "@mui/icons-material";
import {
  Box,
  ButtonBase,
  IconButton,
  Popover,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { setDarkMode } from "../redux/globalStateSlice.ts";
import { useAppDispatch, useAppSelector } from "../redux/hooks.ts";
import SessionManager, { UserSettings } from "../session";
import Moon from "../component/Icons/Moon.tsx";
import Sunny from "../component/Icons/Sunny.tsx";
import SunWithTime from "../component/Icons/SunWithTime.tsx";
import { setAccent, useAccent } from "./appearance.ts";
import { withReveal } from "./ui/reveal.ts";
import { springTransition } from "./motion.ts";
import { ACCENTS, generateColors, SITE_ACCENT } from "./scheme.ts";
import { useSiteSeed } from "./useM3Theme.ts";

// One swatch: a circle split into the accent's primary, secondary container and tertiary
// container, the way Android's wallpaper color picker shows a scheme. The selected one
// morphs from a circle into a rounded square on the fast spatial spring.
const Swatch = ({
  seed,
  label,
  selected,
  onClick,
}: {
  seed: string;
  label: string;
  selected: boolean;
  onClick: (e: React.MouseEvent) => void;
}) => {
  const theme = useTheme();
  const colors = useMemo(() => generateColors(seed, theme.palette.mode), [seed, theme.palette.mode]);
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      sx={{
        flexDirection: "column",
        gap: 0.75,
        borderRadius: 3,
        p: 0.5,
        width: "100%",
        touchAction: "manipulation",
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          position: "relative",
          overflow: "hidden",
          borderRadius: selected ? "16px" : "24px",
          outline: selected ? `2px solid ${theme.palette.text.primary}` : "2px solid transparent",
          outlineOffset: 2,
          transition: [
            springTransition(["border-radius"], "fastSpatial"),
            springTransition(["outline-color"], "fastEffects"),
          ].join(", "),
          "&:active": { borderRadius: "12px" },
        }}
      >
        <Box sx={{ position: "absolute", inset: 0, bottom: "50%", bgcolor: colors.primary }} />
        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: "50%",
            top: "50%",
            bottom: 0,
            bgcolor: colors.secondaryContainer,
          }}
        />
        <Box
          sx={{ position: "absolute", left: "50%", right: 0, top: "50%", bottom: 0, bgcolor: colors.tertiaryContainer }}
        />
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Box
            sx={{
              width: 24,
              height: 24,
              borderRadius: "50%",
              bgcolor: colors.primaryContainer,
              color: colors.onPrimaryContainer,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: selected ? "scale(1)" : "scale(0)",
              transition: springTransition(["transform"], "fastSpatial"),
            }}
          >
            <CheckRounded sx={{ fontSize: 16 }} />
          </Box>
        </Box>
      </Box>
      <Typography
        variant="caption"
        sx={{
          color: selected ? "text.primary" : "text.secondary",
          fontWeight: selected ? 500 : 400,
          lineHeight: 1.2,
        }}
      >
        {label}
      </Typography>
    </ButtonBase>
  );
};

export const ModeSelector = ({ dense, fullWidth }: { dense?: boolean; fullWidth?: boolean }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const darkMode = useAppSelector((state) => state.globalState.darkMode);
  const applied = darkMode === undefined ? "system" : darkMode ? "dark" : "light";
  // Optimistic: the tapped segment lights up at once, the theme follows on the next frame.
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => setShown(null), [applied]);
  const current = shown ?? applied;
  const pick = (e: React.MouseEvent<HTMLElement>, v: string | null) => {
    if (!v || v === current) return;
    setShown(v);
    const setting = v === "light" ? false : v === "dark" ? true : undefined;
    SessionManager.set(UserSettings.PreferredDarkMode, setting);
    withReveal(e, () => dispatch(setDarkMode(setting)));
  };
  const seg = {
    px: dense ? 1.25 : 2,
    whiteSpace: "nowrap",
    flex: fullWidth ? 1 : undefined,
    minWidth: 0,
    gap: 0.75,
  } as const;
  return (
    <ToggleButtonGroup
      value={current}
      exclusive
      onChange={pick}
      size={dense ? "small" : "medium"}
      aria-label={t("navbar.appearanceMode")}
      sx={{
        width: fullWidth ? "100%" : undefined,
        maxWidth: "100%",
        // M3 Expressive connected button group: 2dp gaps, round outer corners, small inner
        // corners; the selected segment fills with primary and morphs into a full pill.
        gap: "2px",
        "& .MuiToggleButton-root": {
          touchAction: "manipulation",
          border: "none !important",
          margin: "0 !important",
          height: dense ? 36 : 40,
          fontSize: "0.8125rem",
          fontWeight: 500,
          bgcolor: theme.m3.surfaceContainerHighest,
          color: theme.m3.onSurfaceVariant,
          borderRadius: "8px !important",
          transition: [
            springTransition(["border-radius"], "fastSpatial"),
            springTransition(["background-color", "color"], "fastEffects"),
          ].join(", "),
          "&:first-of-type": { borderTopLeftRadius: "20px !important", borderBottomLeftRadius: "20px !important" },
          "&:last-of-type": { borderTopRightRadius: "20px !important", borderBottomRightRadius: "20px !important" },
          "&:hover": { bgcolor: theme.m3.surfaceContainerHigh },
          "&:active": { borderRadius: "4px !important" },
          "&.Mui-selected, &.Mui-selected:hover": {
            bgcolor: theme.m3.primary,
            color: theme.m3.onPrimary,
            borderRadius: "20px !important",
            fontWeight: 600,
          },
        },
      }}
    >
      <ToggleButton value="light" sx={seg}>
        <Sunny fontSize="small" />
        {t("navbar.appearanceLight")}
      </ToggleButton>
      <ToggleButton value="system" sx={seg}>
        <SunWithTime fontSize="small" />
        {t("navbar.appearanceSystem")}
      </ToggleButton>
      <ToggleButton value="dark" sx={seg}>
        <Moon fontSize="small" />
        {t("navbar.appearanceBlack")}
      </ToggleButton>
    </ToggleButtonGroup>
  );
};

export const AccentSelector = () => {
  const { t } = useTranslation();
  const accent = useAccent();
  const siteSeed = useSiteSeed();
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => setShown(null), [accent]);
  const current = shown ?? accent;
  const pick = (e: React.MouseEvent, key: string) => {
    if (key === current) return;
    setShown(key);
    withReveal(e, () => setAccent(key));
  };
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 72px))", gap: 0.5, mx: -0.5 }}>
      {ACCENTS.map((a) => (
        <Swatch
          key={a.key}
          seed={a.seed}
          label={t(`navbar.accent_${a.key}`)}
          selected={current === a.key}
          onClick={(e) => pick(e, a.key)}
        />
      ))}
      {siteSeed && (
        <Swatch
          seed={siteSeed}
          label={t("navbar.appearanceSite")}
          selected={current === SITE_ACCENT}
          onClick={(e) => pick(e, SITE_ACCENT)}
        />
      )}
    </Box>
  );
};

export const AppearancePanel = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ p: 2.5, width: 340, maxWidth: "calc(100vw - 32px)", boxSizing: "border-box" }}>
      <Typography variant="subtitle2" sx={{ mb: 1.25, color: "text.secondary" }}>
        {t("navbar.appearanceMode")}
      </Typography>
      <ModeSelector dense fullWidth />
      <Typography variant="subtitle2" sx={{ mt: 2.5, mb: 1, color: "text.secondary" }}>
        {t("navbar.appearanceAccent")}
      </Typography>
      <AccentSelector />
    </Box>
  );
};

export const AppearancePopover = ({
  open,
  anchorEl,
  onClose,
}: {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
}) => (
  <Popover
    open={open}
    anchorEl={anchorEl}
    onClose={onClose}
    anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
    transformOrigin={{ vertical: "top", horizontal: "right" }}
    slotProps={{ paper: { sx: { borderRadius: "28px", bgcolor: (t) => t.m3.surfaceContainerHigh } } }}
  >
    <AppearancePanel />
  </Popover>
);

const AppearanceButton = ({ size = "large" }: { size?: "small" | "medium" | "large" }) => {
  const { t } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title={t("navbar.appearance")}>
        <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size={size} aria-label={t("navbar.appearance")}>
          <PaletteOutlined />
        </IconButton>
      </Tooltip>
      <AppearancePopover open={!!anchorEl} anchorEl={anchorEl} onClose={() => setAnchorEl(null)} />
    </>
  );
};

export default AppearanceButton;
