// 空盒 Sora: the “关于<站点名称>” page — the site owner's card. Nickname, avatar, introduction and
// social links are edited in 管理面板 → 参数设置 → 站点信息.
import { Icon } from "@iconify/react";
import { OpenInNew } from "@mui/icons-material";
import { alpha, Box, Container, Typography, useMediaQuery, useTheme } from "@mui/material";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AboutLink } from "../../../api/site.ts";
import { shapePolygon } from "../../../m3/shapes.ts";
import { M3Shape } from "../../../m3/ui/Shape.tsx";
import { SP } from "../../../m3/ui/springs.ts";
import { usePress } from "../../../m3/ui/usePress.ts";
import { useAppSelector } from "../../../redux/hooks.ts";
import PageContainer from "../PageContainer.tsx";
import PageHeader from "../PageHeader.tsx";

export const isWebLink = (url: string) => /^https?:\/\//i.test(url);

export const linkTarget = (url: string) => (isWebLink(url) ? { target: "_blank", rel: "noopener noreferrer" } : {});

const hostOf = (url: string) => {
  try {
    return isWebLink(url) ? new URL(url).host : "";
  } catch {
    return "";
  }
};

const About = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const wide = useMediaQuery(theme.breakpoints.up("sm"));
  const about = useAppSelector((s) => s.siteConfig.basic.config.sora_about);
  const siteTitle = useAppSelector((s) => s.siteConfig.basic.config.title);
  const tiny = useMediaQuery("(max-width:359.95px)");
  const reduce = useReducedMotion();
  const { pressed, handlers } = usePress();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const links = about?.links ?? [];
  const name = about?.name ?? "";
  const avatar = about?.avatar && !avatarFailed ? about.avatar : "";

  return (
    <PageContainer>
      <Container maxWidth="md">
        {/* Header and owner card share the tertiary green, so the name reads as part of the same block. */}
        <PageHeader title={t("navbar.aboutSora", { name: siteTitle ?? "" })} tone="tertiary" />
        {!name && !avatar && links.length === 0 && !about?.bio ? (
          <Typography sx={{ color: m.onSurfaceVariant, py: 6, textAlign: "center" }}>{t("soraAbout.empty")}</Typography>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pb: 4 }}>
            {/* Owner card: avatar beside the name on every width; the avatar and its ring share one
                shape, so they stay centred on each other while it blooms under the finger. */}
            <Box
              sx={{
                position: "relative",
                overflow: "hidden",
                isolation: "isolate",
                display: "flex",
                flexDirection: tiny ? "column" : "row",
                alignItems: tiny ? "flex-start" : "center",
                gap: wide ? 4 : 2.5,
                p: wide ? 5 : 3,
                minHeight: wide ? 248 : undefined,
                borderRadius: wide ? "48px" : "32px",
                bgcolor: m.tertiaryContainer,
                color: m.onTertiaryContainer,
              }}
            >
              <M3Shape
                shape="softBurst"
                size={wide ? 300 : 150}
                color={m.tertiary}
                sx={{
                  // On a phone the name fills the right side, so the shape tucks under the avatar instead.
                  position: "absolute",
                  right: wide ? -70 : undefined,
                  left: wide ? undefined : -56,
                  bottom: wide ? -120 : -78,
                  opacity: 0.9,
                  zIndex: -1,
                }}
              />
              <M3Shape
                shape="pill"
                size={wide ? 96 : 56}
                color={m.surfaceContainerLowest}
                sx={{
                  position: "absolute",
                  right: wide ? 230 : 96,
                  top: wide ? -36 : -24,
                  opacity: 0.5,
                  zIndex: -1,
                  rotate: "-24deg",
                }}
              />
              <motion.div
                initial={reduce ? false : { scale: 0.6, rotate: -30, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={SP.bouncy}
                style={{ flexShrink: 0 }}
              >
                <Box
                  {...handlers}
                  sx={{
                    width: wide ? 176 : 112,
                    height: wide ? 176 : 112,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: alpha(m.surfaceContainerLowest, 0.7),
                    clipPath: shapePolygon(pressed ? "clover8" : "cookie12"),
                    transition: "clip-path 650ms var(--m3-spring-slow-spatial)",
                    touchAction: "manipulation",
                    userSelect: "none",
                  }}
                >
                  <Box
                    sx={{
                      width: wide ? 156 : 98,
                      height: wide ? 156 : 98,
                      bgcolor: m.surfaceContainerLowest,
                      clipPath: shapePolygon(pressed ? "clover8" : "cookie12"),
                      transition: "clip-path 650ms var(--m3-spring-slow-spatial)",
                    }}
                  >
                    {avatar && (
                      <Box
                        component="img"
                        src={avatar}
                        alt={t("soraAbout.avatarAlt", { name })}
                        onError={() => setAvatarFailed(true)}
                        draggable={false}
                        sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    )}
                  </Box>
                </Box>
              </motion.div>
              <Box sx={{ minWidth: 0 }}>
                <Box
                  component="span"
                  sx={{
                    px: 1.5,
                    height: 28,
                    display: "inline-flex",
                    alignItems: "center",
                    borderRadius: "14px",
                    bgcolor: m.tertiary,
                    color: m.onTertiary,
                    fontWeight: 700,
                    fontSize: "0.8125rem",
                  }}
                >
                  {t("soraAbout.owner")}
                </Box>
                <Typography
                  component="h2"
                  sx={{
                    mt: 1,
                    fontSize: wide ? "3.25rem" : "2.125rem",
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    lineHeight: 1.1,
                    wordBreak: "break-word",
                  }}
                >
                  {name}
                </Typography>
                {about?.bio && (
                  <Typography sx={{ mt: 1.5, fontSize: "1.0625rem", lineHeight: 1.7, whiteSpace: "pre-line" }}>
                    {about.bio}
                  </Typography>
                )}
              </Box>
            </Box>

            {links.length > 0 && (
              <Box
                component="ul"
                aria-label={t("soraAbout.links")}
                sx={{
                  listStyle: "none",
                  m: 0,
                  p: 0,
                  display: "grid",
                  gridTemplateColumns: wide && links.length > 1 ? "repeat(2, minmax(0,1fr))" : "minmax(0,1fr)",
                  gap: "4px",
                }}
              >
                {links.map((l, i) => (
                  <Box
                    component="li"
                    key={i}
                    sx={{
                      gridColumn:
                        wide && links.length > 1 && links.length % 2 === 1 && i === links.length - 1
                          ? "1 / -1"
                          : undefined,
                    }}
                  >
                    <SocialLink link={l} index={i} count={links.length} twoCols={wide && links.length > 1} />
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        )}
      </Container>
    </PageContainer>
  );
};

// One social link as a segment of an M3 Expressive list: big outer corners on the ends,
// the icon in a shape that turns from a circle into a flower while the row is pressed.
const SocialLink = ({
  link,
  index,
  count,
  twoCols,
}: {
  link: AboutLink;
  index: number;
  count: number;
  twoCols: boolean;
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, handlers } = usePress();
  // Corners: the block of links reads as one rounded shape; an odd last link spans both columns.
  const cols = twoCols ? 2 : 1;
  const lastRowStart = cols === 2 ? count - (count % 2 === 1 ? 1 : 2) : count - 1;
  const big = 28;
  const small = 8;
  const tl = index === 0 ? big : small;
  const tr = index === Math.min(cols, count) - 1 ? big : small;
  const bl = index === lastRowStart ? big : small;
  const br = index === count - 1 ? big : small;
  const host = hostOf(link.url);
  return (
    <motion.a
      href={link.url}
      {...linkTarget(link.url)}
      {...handlers}
      animate={reduce ? undefined : { scale: pressed ? 0.98 : 1 }}
      transition={SP.fastSpatial}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        minHeight: 80,
        padding: "12px 20px",
        borderRadius: `${tl}px ${tr}px ${br}px ${bl}px`,
        background: m.surfaceContainerHigh,
        color: m.onSurface,
        textDecoration: "none",
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {/* Children never take the pointer, so a press that re-renders them still ends in a click on the link. */}
      <Box
        sx={{
          pointerEvents: "none",
          width: 52,
          height: 52,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: m.secondaryContainer,
          color: m.onSecondaryContainer,
          clipPath: shapePolygon(pressed ? "flower" : "circle"),
          transition: "clip-path 500ms var(--m3-spring-default-spatial)",
        }}
      >
        {link.icon && <Icon icon={link.icon} width={28} height={28} style={{ pointerEvents: "none" }} />}
      </Box>
      <Box sx={{ minWidth: 0, flexGrow: 1, pointerEvents: "none" }}>
        <Typography sx={{ fontWeight: 700, fontSize: "1.0625rem", wordBreak: "break-word" }}>{link.name}</Typography>
        {host && (
          <Typography variant="body2" sx={{ color: m.onSurfaceVariant, wordBreak: "break-all" }}>
            {host}
          </Typography>
        )}
      </Box>
      <OpenInNew fontSize="small" sx={{ color: alpha(m.onSurface, 0.6), flexShrink: 0, pointerEvents: "none" }} />
    </motion.a>
  );
};

export default About;
