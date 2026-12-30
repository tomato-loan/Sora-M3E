import { Box, IconButton, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
import { ReactNode, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import ArrowClockwiseFilled from "../../component/Icons/ArrowClockwiseFilled.tsx";
import { ShapeName } from "../shapes.ts";
import { M3Shape } from "./Shape.tsx";
import { useScrollProgress } from "./useScrollProgress.ts";

export interface ExpressiveHeaderProps {
  title: string;
  subtitle?: ReactNode;
  loading?: boolean;
  onRefresh?: () => void;
  secondaryAction?: ReactNode;
  tone?: "primary" | "tertiary" | "secondary";
}

const PICK: ShapeName[][] = [
  ["cookie9", "pill"],
  ["clover4", "sunny"],
  ["flower", "oval"],
  ["softBurst", "cookie6"],
  ["clover8", "pill"],
  ["cookie12", "gem"],
  ["verySunny", "cookie4"],
];

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

// Big color-block page header: oversized emphasized title over a tonal container with two
// large library shapes cropped at the edge. Scrolling shrinks the title and turns the shapes.
const ExpressiveHeader = ({ title, subtitle, loading, onRefresh, secondaryAction, tone }: ExpressiveHeaderProps) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const ref = useRef<HTMLDivElement>(null);
  useScrollProgress(ref, 200);
  const { pathname } = useLocation();
  const h = hash(pathname.split("/").slice(0, 3).join("/"));
  const pair = PICK[h % PICK.length];
  const tn = tone ?? (["primary", "tertiary", "secondary"] as const)[h % 3];
  const bg = useMemo(
    () => ({ primary: theme.m3.primaryContainer, tertiary: theme.m3.tertiaryContainer, secondary: theme.m3.secondaryContainer })[tn],
    [theme, tn],
  );
  const fg = { primary: theme.m3.onPrimaryContainer, tertiary: theme.m3.onTertiaryContainer, secondary: theme.m3.onSecondaryContainer }[tn];
  const accent = { primary: theme.m3.primary, tertiary: theme.m3.tertiary, secondary: theme.m3.secondary }[tn];

  return (
    <Box
      ref={ref}
      className="m3-page-header"
      sx={{
        position: "relative",
        overflow: "hidden",
        bgcolor: bg,
        color: fg,
        borderRadius: compact ? "24px" : "36px",
        px: compact ? 2.5 : 4,
        pt: compact ? 2 : 4.5,
        pb: compact ? 1.75 : 3.5,
        mb: compact ? 1.5 : 3,
        minHeight: compact ? 84 : 176,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        isolation: "isolate",
        transition: "background-color 400ms",
      }}
    >
      <M3Shape
        shape={pair[0]}
        size={compact ? 116 : 260}
        color={accent}
        sx={{
          position: "absolute",
          right: compact ? -30 : -40,
          top: compact ? -40 : -80,
          opacity: 0.9,
          zIndex: -1,
          rotate: "calc(var(--sp, 0) * 90deg)",
          scale: "calc(1 - var(--sp, 0) * 0.15)",
          willChange: "transform",
        }}
        spin={0}
      />
      <M3Shape
        shape={pair[1]}
        size={compact ? 56 : 120}
        color={theme.m3.surfaceContainerLowest}
        sx={{
          position: "absolute",
          right: compact ? 70 : 190,
          bottom: compact ? -24 : -44,
          opacity: 0.55,
          zIndex: -1,
          rotate: "calc(var(--sp, 0) * -120deg)",
        }}
      />
      <Box sx={{ display: "flex", alignItems: "flex-end", gap: 1, flexWrap: "wrap" }}>
        <Typography
          component="h1"
          sx={{
            fontSize: compact ? "1.625rem" : "3.25rem",
            lineHeight: 1.08,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            transformOrigin: "left bottom",
            scale: "calc(1 - var(--sp, 0) * 0.12)",
            maxWidth: "calc(100% - 64px)",
            wordBreak: "keep-all",
          }}
        >
          {title}
        </Typography>
        {onRefresh && (
          <Tooltip title={t("application:fileManager.refresh")}>
            <span>
              <IconButton
                onClick={onRefresh}
                disabled={loading}
                sx={{
                  color: fg,
                  bgcolor: "rgba(255,255,255,0.28)",
                  "&:hover": { bgcolor: "rgba(255,255,255,0.42)" },
                  mb: 0.5,
                  "& svg": {
                    transition: "rotate 600ms cubic-bezier(0.38, 1.21, 0.22, 1)",
                    rotate: loading ? "360deg" : "0deg",
                  },
                }}
              >
                <ArrowClockwiseFilled />
              </IconButton>
            </span>
          </Tooltip>
        )}
      </Box>
      {subtitle && (
        <Typography variant="body1" sx={{ mt: 1, opacity: 0.86, maxWidth: 560 }}>
          {subtitle}
        </Typography>
      )}
      {secondaryAction && (
        <Box sx={{ mt: 2, display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>{secondaryAction}</Box>
      )}
    </Box>
  );
};

export default ExpressiveHeader;
