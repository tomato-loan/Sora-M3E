// 空盒 Sora: the edition block on 管理面板 → 概况. On top, 空盒 Sora itself (version, the
// Cloudreve release it is built on, the author, repository and documents, release notes);
// below it, the upstream Cloudreve card and its announcement thread, joined into one surface.
import Giscus from "@giscus/react";
import { ExpandMore, GitHub, OpenInNew } from "@mui/icons-material";
import { alpha, Box, ButtonBase, Collapse, Skeleton, Typography, useMediaQuery, useTheme } from "@mui/material";
import i18next from "i18next";
import { motion, useReducedMotion } from "motion/react";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { HomepageSummary } from "../../../api/dashboard.ts";
import {
  SORA_AUTHOR,
  SORA_BASE_CLOUDREVE,
  SORA_RELEASES,
  SORA_VERSION,
  SoraLinks,
  SoraRelease,
} from "../../../constants/sora.ts";
import { SP } from "../../../m3/ui/springs.ts";
import { usePress } from "../../../m3/ui/usePress.ts";
import Book from "../../Icons/Book.tsx";
import CommentMultiple from "../../Icons/CommentMultiple.tsx";
import Discord from "../../Icons/Discord.tsx";
import HomeIcon from "../../Icons/Home.tsx";
import Telegram from "../../Icons/Telegram.tsx";

const open = (url: string) => window.open(url, "_blank", "noopener");

// A pill action that squeezes toward square while pressed.
const PillLink = ({
  href,
  icon,
  children,
  filled,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
  filled?: boolean;
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, handlers } = usePress();
  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...handlers}
      animate={reduce ? undefined : { borderRadius: pressed ? 12 : 24 }}
      transition={SP.fastSpatial}
      style={{
        height: 48,
        padding: "0 20px",
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        borderRadius: 24,
        textDecoration: "none",
        fontWeight: 600,
        fontSize: "0.9375rem",
        whiteSpace: "nowrap",
        background: filled ? m.primary : alpha(m.onPrimaryContainer, 0.1),
        color: filled ? m.onPrimary : m.onPrimaryContainer,
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {icon}
      {children}
    </motion.a>
  );
};

const SoraHero = ({ version }: { version: string }) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  const { pressed, handlers } = usePress();
  return (
    <Box
      sx={{
        position: "relative",
        overflow: "hidden",
        bgcolor: m.primaryContainer,
        color: m.onPrimaryContainer,
        p: { xs: 3, md: 5 },
        borderRadius: "inherit",
        borderBottomLeftRadius: "8px",
        borderBottomRightRadius: "8px",
      }}
    >
      <Box sx={{ display: "flex", gap: { xs: 2, md: 3 }, alignItems: "center", flexWrap: "wrap" }}>
        {/* The app icon already carries its own sticker outline, so it is shown whole rather than
            clipped into a second shape that would sit off-center behind it. */}
        <Box
          {...handlers}
          component="img"
          src="/static/img/sora/apple-touch-icon.png"
          alt=""
          draggable={false}
          sx={{
            width: wide ? 104 : 80,
            height: wide ? 104 : 80,
            flexShrink: 0,
            display: "block",
            objectFit: "contain",
            transform: pressed ? "scale(0.92) rotate(-6deg)" : "none",
            transition: "transform 450ms var(--m3-spring-fast-spatial)",
            touchAction: "manipulation",
            userSelect: "none",
          }}
        />
        <Box sx={{ minWidth: 0, flex: "1 1 240px" }}>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.5, flexWrap: "wrap" }}>
            <Typography
              component="h2"
              sx={{
                fontSize: { xs: "2rem", md: "2.75rem" },
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: "-0.02em",
              }}
            >
              {t("soraEdition.name")}
            </Typography>
            <Box
              component="span"
              sx={{
                px: 1.5,
                height: 32,
                display: "inline-flex",
                alignItems: "center",
                borderRadius: "16px",
                bgcolor: m.primary,
                color: m.onPrimary,
                fontWeight: 700,
                fontSize: "0.9375rem",
              }}
            >
              {version}
            </Box>
          </Box>
          <Typography sx={{ mt: 1, fontSize: "1rem", lineHeight: 1.6 }}>
            {t("soraEdition.basedOn", { version: SORA_BASE_CLOUDREVE })}
          </Typography>
          <Typography sx={{ fontSize: "1rem", lineHeight: 1.6 }}>
            {t("soraEdition.author")}{" "}
            <Box
              component="a"
              href={SoraLinks.author}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ color: "inherit", fontWeight: 700, textUnderlineOffset: 3 }}
            >
              {SORA_AUTHOR}
            </Box>
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: { xs: 2.5, md: 3.5 } }}>
        <PillLink href={SoraLinks.repo} icon={<GitHub fontSize="small" />} filled>
          {t("soraEdition.repo")}
        </PillLink>
        <PillLink href={SoraLinks.docs} icon={<Book fontSize="small" />}>
          {t("soraEdition.docs")}
        </PillLink>
        <PillLink href={SoraLinks.site} icon={<HomeIcon fontSize="small" />}>
          {t("soraEdition.site")}
        </PillLink>
        <PillLink href={SoraLinks.issues} icon={<CommentMultiple fontSize="small" />}>
          {t("soraEdition.issue")}
        </PillLink>
      </Box>
    </Box>
  );
};

// Release notes: each release is a row of one segmented list; the newest starts open.
const Releases = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const [openV, setOpenV] = useState<string | null>(SORA_RELEASES[0]?.version ?? null);
  return (
    <Box sx={{ bgcolor: m.surfaceContainer, p: { xs: 2, md: 3 }, borderRadius: "8px" }}>
      <Typography component="h3" sx={{ fontSize: "1.375rem", fontWeight: 700, mb: 2, px: 1 }}>
        {t("soraEdition.changelog")}
      </Typography>
      <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        {SORA_RELEASES.map((r, i) => (
          <ReleaseRow
            key={r.version}
            r={r}
            on={openV === r.version}
            first={i === 0}
            last={i === SORA_RELEASES.length - 1}
            onToggle={() => setOpenV(openV === r.version ? null : r.version)}
          />
        ))}
      </Box>
    </Box>
  );
};

const ReleaseRow = ({
  r,
  on,
  first,
  last,
  onToggle,
}: {
  r: SoraRelease;
  on: boolean;
  first: boolean;
  last: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const groups: [string, string[], string, string][] = [
    ["added", r.added, m.primaryContainer, m.onPrimaryContainer],
    ["improved", r.improved, m.secondaryContainer, m.onSecondaryContainer],
    ["fixed", r.fixed, m.tertiaryContainer, m.onTertiaryContainer],
  ];
  const top = first ? 24 : 6;
  const bottom = last ? 24 : 6;
  return (
    <motion.div
      animate={{
        borderTopLeftRadius: top,
        borderTopRightRadius: top,
        borderBottomLeftRadius: bottom,
        borderBottomRightRadius: bottom,
      }}
      transition={SP.defaultSpatial}
      style={{ overflow: "hidden", background: m.surfaceContainerLowest }}
    >
      <ButtonBase
        onClick={onToggle}
        aria-expanded={on}
        sx={{
          width: "100%",
          minHeight: 64,
          px: 2.5,
          gap: 2,
          justifyContent: "flex-start",
          textAlign: "left",
          "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: -4 },
        }}
      >
        <Typography sx={{ fontWeight: 800, fontSize: "1.25rem" }}>{r.version}</Typography>
        <Typography variant="body2" sx={{ color: m.onSurfaceVariant, flexGrow: 1 }}>
          {r.date}
        </Typography>
        <motion.span animate={{ rotate: on ? 180 : 0 }} transition={SP.fastSpatial} style={{ display: "flex" }}>
          <ExpandMore />
        </motion.span>
      </ButtonBase>
      <Collapse in={on} timeout={{ enter: 300, exit: 200 }}>
        <Box sx={{ px: 2.5, pb: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
          {groups
            .filter(([, items]) => items.length > 0)
            .map(([kind, items, bg, fg]) => (
              <Box key={kind}>
                <Box
                  component="span"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: 28,
                    px: 1.5,
                    borderRadius: "14px",
                    bgcolor: bg,
                    color: fg,
                    fontWeight: 700,
                    fontSize: "0.8125rem",
                  }}
                >
                  {t(`soraEdition.${kind}`)}
                </Box>
                <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, display: "flex", flexDirection: "column", gap: 0.75 }}>
                  {items.map((k) => (
                    <Typography component="li" key={k} variant="body2" sx={{ lineHeight: 1.7 }}>
                      {t(`soraEdition.log.${k}`)}
                    </Typography>
                  ))}
                </Box>
              </Box>
            ))}
        </Box>
      </Collapse>
    </motion.div>
  );
};

// The upstream Cloudreve card (logo, version and commit, project links) — kept as it was, restyled.
const Upstream = ({ summary }: { summary?: HomepageSummary }) => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const m = theme.m3;
  const links: [string, ReactNode, string][] = [
    [t("summary.homepage"), <HomeIcon />, "https://cloudreve.org"],
    [t("summary.github"), <GitHub />, "https://github.com/cloudreve/cloudreve"],
    [t("summary.documents"), <Book />, "https://docs.cloudreve.org/"],
    [t("summary.discordCommunity"), <Discord />, "https://discord.gg/WTpMFpZT76"],
    [t("summary.telegram"), <Telegram />, "https://t.me/cloudreve_official"],
    [t("summary.forum"), <CommentMultiple />, "https://github.com/cloudreve/cloudreve/discussions"],
  ];
  return (
    <Box sx={{ bgcolor: m.surfaceContainer, p: { xs: 2, md: 3 }, height: "100%", boxSizing: "border-box" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, px: 1, mb: 2 }}>
        <Box component="img" sx={{ width: 56, height: 56 }} alt="Cloudreve" src={"/static/img/cloudreve.svg"} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.2 }}>Cloudreve</Typography>
          <Typography variant="body2" sx={{ color: m.onSurfaceVariant }}>
            {summary ? summary.version.version : <Skeleton variant={"text"} width={70} />}
            {summary && (
              <Box component={"span"} sx={{ ml: 1, opacity: 0.7 }}>
                #{summary.version.commit}
              </Box>
            )}
          </Typography>
        </Box>
      </Box>
      <Box component="nav" aria-label="Cloudreve" sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        {links.map(([label, icon, url], i) => (
          <ButtonBase
            key={url}
            onClick={() => open(url)}
            sx={{
              minHeight: 52,
              px: 2,
              gap: 2,
              justifyContent: "flex-start",
              bgcolor: m.surfaceContainerLowest,
              borderRadius: `${i === 0 ? 20 : 4}px ${i === 0 ? 20 : 4}px ${i === links.length - 1 ? 20 : 4}px ${
                i === links.length - 1 ? 20 : 4
              }px`,
              transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
              "&:hover": { bgcolor: alpha(m.onSurface, 0.06) },
              "&:active": { borderRadius: "14px" },
              "& .MuiSvgIcon-root": { color: m.onSurfaceVariant },
              "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: -2 },
            }}
          >
            {icon}
            <Typography sx={{ flexGrow: 1, textAlign: "left", fontWeight: 500 }}>{label}</Typography>
            <OpenInNew fontSize="small" />
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
};

const Announcement = () => {
  const theme = useTheme();
  const m = theme.m3;
  const { t } = useTranslation("dashboard");
  return (
    <Box
      sx={{ bgcolor: m.surfaceContainer, p: { xs: 2, md: 3 }, height: "100%", boxSizing: "border-box", minWidth: 0 }}
    >
      <Typography component="h3" sx={{ fontSize: "1.375rem", fontWeight: 700, mb: 2, px: 1 }}>
        {t("soraEdition.announcement")}
      </Typography>
      <Box sx={{ bgcolor: m.surfaceContainerLowest, borderRadius: "20px", p: { xs: 1.5, md: 2.5 } }}>
        <Giscus
          id="comments"
          repo="cloudreve/cloudreve"
          repoId="MDEwOlJlcG9zaXRvcnkxMjAxNTYwNzY="
          mapping={"number"}
          term={i18next.language == "zh-CN" ? "2170" : "2169"}
          reactionsEnabled={"1"}
          emitMetadata={"0"}
          inputPosition={"bottom"}
          theme={theme.palette.mode === "dark" ? "dark" : "light"}
          lang={i18next.language == "zh-CN" ? "zh-CN" : "en"}
          loading={"lazy"}
        />
      </Box>
    </Box>
  );
};

const SoraEdition = ({ summary }: { summary?: HomepageSummary }) => {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  return (
    <Box
      component="section"
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        borderRadius: { xs: "28px", md: "40px" },
        overflow: "hidden",
      }}
    >
      <SoraHero version={summary?.version.sora || SORA_VERSION} />
      <Releases />
      {/* Cloudreve and its announcement thread share one row, split by a hairline gap. */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: wide ? "minmax(260px, 4fr) minmax(0, 8fr)" : "minmax(0,1fr)",
          gap: "4px",
          borderRadius: "8px",
          overflow: "hidden",
        }}
      >
        <Upstream summary={summary} />
        <Announcement />
      </Box>
    </Box>
  );
};

export default SoraEdition;
