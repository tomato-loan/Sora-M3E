// 空盒 Sora: the home page's open-source section — the repository, its live star count and
// licence, a split button (visit the repository, or open the menu for the clone address,
// issues, pull requests and the deployment guide) and the optional cloud-drive download.
import {
  CloudDownloadOutlined,
  ContentCopyOutlined,
  ExpandMore,
  GitHub,
  MenuBookOutlined,
  BugReportOutlined,
  MergeTypeOutlined,
  StarOutline,
  BalanceOutlined,
  NewReleasesOutlined,
} from "@mui/icons-material";
import {
  alpha,
  Box,
  Container,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { motion, useReducedMotion } from "motion/react";
import { enqueueSnackbar } from "notistack";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SORA_BASE_CLOUDREVE, SORA_REPO_SLUG, SORA_VERSION, SoraLinks } from "../../../constants/sora.ts";
import { shapePolygon } from "../../../m3/shapes.ts";
import { SP } from "../../../m3/ui/springs.ts";
import { usePress } from "../../../m3/ui/usePress.ts";
import { useAppSelector } from "../../../redux/hooks.ts";

let starCache: number | null = null;

const useStars = () => {
  const [stars, setStars] = useState<number | null>(starCache);
  useEffect(() => {
    if (starCache !== null) return;
    const ctl = new AbortController();
    fetch(SoraLinks.api, { signal: ctl.signal, headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { stargazers_count?: number }) => {
        if (typeof d.stargazers_count === "number") {
          starCache = d.stargazers_count;
          setStars(d.stargazers_count);
        }
      })
      .catch(() => undefined);
    return () => ctl.abort();
  }, []);
  return stars;
};

// A stat tile: an icon in a shape, the figure and what it counts.
const Stat = ({
  icon,
  value,
  label,
  href,
  shape,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  href: string;
  shape: "sunny" | "cookie9" | "clover4";
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const { pressed, handlers } = usePress();
  return (
    <Box
      component="a"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...handlers}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        p: 1.5,
        pr: 2.5,
        minWidth: 0,
        borderRadius: pressed ? "16px" : "28px",
        bgcolor: m.surfaceContainerLowest,
        color: m.onSurface,
        textDecoration: "none",
        transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
        "&:hover": { bgcolor: alpha(m.surfaceContainerLowest, 0.7) },
        "&:focus-visible": { outline: `2px solid ${m.secondary}`, outlineOffset: 2 },
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: m.tertiaryContainer,
          color: m.onTertiaryContainer,
          clipPath: shapePolygon(pressed ? "flower" : shape),
          transition: "clip-path 500ms var(--m3-spring-default-spatial)",
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 800, fontSize: "1.25rem", lineHeight: 1.2, wordBreak: "break-word" }}>
          {value}
        </Typography>
        <Typography variant="body2" sx={{ color: m.onSurfaceVariant }}>
          {label}
        </Typography>
      </Box>
    </Box>
  );
};

// M3 Expressive split button: a leading action and a trailing menu toggle, 2dp apart. The inner
// corners stay small; the open toggle morphs into a full circle and its chevron turns over.
const RepoSplitButton = ({ wide }: { wide: boolean }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const lead = usePress();
  const trail = usePress();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const h = wide ? 64 : 56;
  const r = h / 2;
  const inner = lead.pressed ? 4 : 8;
  const copy = async () => {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(SoraLinks.clone);
      enqueueSnackbar(t("soraHome.os.copied"), { variant: "success" });
    } catch {
      enqueueSnackbar(t("soraHome.os.copyFailed", { url: SoraLinks.clone }), { variant: "warning" });
    }
  };
  const go = (url: string) => () => {
    setOpen(false);
    window.open(url, "_blank", "noopener");
  };
  return (
    <Box sx={{ display: "flex", gap: "2px", width: { xs: "100%", sm: "auto" } }}>
      <motion.a
        href={SoraLinks.repo}
        target="_blank"
        rel="noopener noreferrer"
        {...lead.handlers}
        animate={
          reduce
            ? undefined
            : {
                borderTopLeftRadius: lead.pressed ? 14 : r,
                borderBottomLeftRadius: lead.pressed ? 14 : r,
                borderTopRightRadius: inner,
                borderBottomRightRadius: inner,
              }
        }
        transition={SP.fastSpatial}
        style={{
          height: h,
          flexGrow: 1,
          padding: wide ? "0 32px" : "0 24px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          borderRadius: `${r}px ${inner}px ${inner}px ${r}px`,
          background: m.primary,
          color: m.onPrimary,
          textDecoration: "none",
          fontWeight: 700,
          fontSize: wide ? "1.125rem" : "1rem",
          whiteSpace: "nowrap",
          touchAction: "manipulation",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <GitHub />
        {t("soraHome.os.visit")}
      </motion.a>
      <motion.button
        ref={anchor}
        type="button"
        aria-label={t("soraHome.os.more")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        {...trail.handlers}
        animate={
          reduce
            ? undefined
            : {
                borderTopLeftRadius: open ? r : trail.pressed ? 4 : 8,
                borderBottomLeftRadius: open ? r : trail.pressed ? 4 : 8,
                borderTopRightRadius: r,
                borderBottomRightRadius: r,
              }
        }
        transition={SP.fastSpatial}
        style={{
          height: h,
          width: h,
          flexShrink: 0,
          border: 0,
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: `8px ${r}px ${r}px 8px`,
          background: open ? m.onPrimaryContainer : m.primary,
          color: open ? m.primaryContainer : m.onPrimary,
          transition: "background-color 150ms, color 150ms",
          touchAction: "manipulation",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={SP.fastSpatial} style={{ display: "flex" }}>
          <ExpandMore />
        </motion.span>
      </motion.button>
      <Menu
        open={open}
        anchorEl={anchor.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { mt: 1, minWidth: 220 } } }}
      >
        <MenuItem onClick={copy}>
          <ListItemIcon>
            <ContentCopyOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("soraHome.os.copyClone")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={go(SoraLinks.docs)}>
          <ListItemIcon>
            <MenuBookOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("soraHome.os.docs")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={go(SoraLinks.issues)}>
          <ListItemIcon>
            <BugReportOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("soraHome.os.issue")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={go(SoraLinks.pulls)}>
          <ListItemIcon>
            <MergeTypeOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("soraHome.os.pr")}</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
};

const PanButton = ({ href, wide }: { href: string; wide: boolean }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, handlers } = usePress();
  const h = wide ? 64 : 56;
  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...handlers}
      animate={reduce ? undefined : { borderRadius: pressed ? 14 : h / 2 }}
      transition={SP.fastSpatial}
      style={{
        height: h,
        padding: wide ? "0 32px" : "0 24px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        borderRadius: h / 2,
        background: m.secondaryContainer,
        color: m.onSecondaryContainer,
        textDecoration: "none",
        fontWeight: 700,
        fontSize: wide ? "1.125rem" : "1rem",
        whiteSpace: "nowrap",
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <CloudDownloadOutlined />
      {t("soraHome.os.pan")}
    </motion.a>
  );
};

const OpenSource = ({ title }: { title: ReactNode }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const wide = useMediaQuery("(min-width:900px)");
  const reduce = useReducedMotion();
  const stars = useStars();
  const panUrl = useAppSelector((s) => s.siteConfig.basic.config.sora_about?.pan_url);
  const [owner, repo] = SORA_REPO_SLUG.split("/");

  return (
    <Box component="section" id="sora-opensource" sx={{ scrollMarginTop: 80, py: { xs: 5, md: 8 } }}>
      <Container maxWidth="lg">
        {title}
        <Box
          sx={{
            position: "relative",
            overflow: "hidden",
            borderRadius: { xs: "32px", md: "48px" },
            bgcolor: m.surfaceContainerHigh,
            p: { xs: 3, md: 6 },
            isolation: "isolate",
          }}
        >
          {/* A big slowly turning sunny shape stands behind the repository name. */}
          <motion.div
            aria-hidden
            initial={false}
            animate={reduce ? undefined : { rotate: 360 }}
            transition={reduce ? undefined : { duration: 60, repeat: Infinity, ease: "linear" }}
            style={{
              position: "absolute",
              right: wide ? -120 : -140,
              top: wide ? -120 : -100,
              width: wide ? 460 : 300,
              height: wide ? 460 : 300,
              background: m.primaryContainer,
              clipPath: shapePolygon("verySunny"),
              zIndex: -1,
              opacity: 0.9,
            }}
          />
          <Typography
            component="h3"
            sx={{
              fontFamily: "'Roboto Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: { xs: "1.75rem", md: "3.25rem" },
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: "-0.02em",
              wordBreak: "break-word",
            }}
          >
            <Box component="span" sx={{ color: m.onSurfaceVariant }}>
              {owner}/
            </Box>
            <Box component="span" sx={{ color: m.primary }}>
              {repo}
            </Box>
          </Typography>
          <Typography
            sx={{
              mt: 2,
              maxWidth: 620,
              fontSize: { xs: "1rem", md: "1.125rem" },
              lineHeight: 1.7,
              color: m.onSurfaceVariant,
            }}
          >
            {t("soraHome.os.des", { version: SORA_BASE_CLOUDREVE })}
          </Typography>

          <Box
            sx={{
              mt: { xs: 3, md: 4 },
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(3, minmax(0, max-content))" },
              gap: 1,
            }}
          >
            <Stat
              icon={<StarOutline />}
              value={stars === null ? t("soraHome.os.star") : stars.toLocaleString()}
              label={stars === null ? SORA_REPO_SLUG : t("soraHome.os.stars")}
              href={SoraLinks.repo + "/stargazers"}
              shape="sunny"
            />
            <Stat
              icon={<BalanceOutlined />}
              value="GPL-3.0"
              label={t("soraHome.os.license")}
              href={SoraLinks.repo + "/blob/main/LICENSE"}
              shape="cookie9"
            />
            <Stat
              icon={<NewReleasesOutlined />}
              value={SORA_VERSION}
              label={t("soraHome.os.base", { version: SORA_BASE_CLOUDREVE })}
              href={SoraLinks.changelog}
              shape="clover4"
            />
          </Box>

          <Box sx={{ mt: { xs: 3, md: 4 }, display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
            <RepoSplitButton wide={wide} />
            {panUrl && <PanButton href={panUrl} wide={wide} />}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

export default OpenSource;
