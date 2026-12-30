import {
  ArrowForward,
  ExpandMore,
  HomeOutlined,
  LinkOutlined,
  PlayCircleOutlined,
  SellOutlined,
  SpeedOutlined,
} from "@mui/icons-material";
import {
  alpha,
  Box,
  ButtonBase,
  Collapse,
  Container,
  GlobalStyles,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { motion, useReducedMotion } from "motion/react";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppearanceButton from "../../../m3/AppearancePanel.tsx";
import { ShapeName, shapePolygon } from "../../../m3/shapes.ts";
import { M3Shape } from "../../../m3/ui/Shape.tsx";
import { SP } from "../../../m3/ui/springs.ts";
import { getVasConfig, VasConfig, vasPrice, VasProduct } from "../../../api/sora_e.ts";
import { usePress } from "../../../m3/ui/usePress.ts";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { sizeToString } from "../../../util";
import PageTitle from "../../../router/PageTitle.tsx";
import SessionManager from "../../../session";
import LanguageSwitcher from "../../Common/LanguageSwitcher.tsx";
import Logo from "../../Common/Logo.tsx";
import PoweredBy from "../../Frame/PoweredBy.tsx";
import OpenSource from "./OpenSource.tsx";

const OWNER_QQ = "tencent://AddContact/?fromId=45&fromSubId=1&subcmd=all&uin=3758208070";
const OWNER_HOME = "https://tomato.loan/";
const OWNER_BILIBILI = "https://b23.tv/s2fNWzc";
const IMG = "/static/img/sora-home/";

const HERO_SRCSET = `${IMG}hero-960.webp 960w, ${IMG}hero-1600.webp 1600w, ${IMG}hero-2048.webp 2048w`;

// Features after the lead one: each owns an icon and a resting shape; a press morphs the shape.
const FEATURE_ICONS = [SpeedOutlined, LinkOutlined, SellOutlined, PlayCircleOutlined];
const FEATURE_SHAPES: ShapeName[] = ["cookie9", "clover4", "gem", "sunny"];
const FEATURE_PRESSED: ShapeName[] = ["burst", "clover8", "pentagon", "verySunny"];
type Section = "features" | "store" | "faq" | "opensource" | "owner";

const SectionTitle = ({ children }: { children: ReactNode }) => (
  <Typography
    component="h2"
    sx={{
      fontSize: { xs: "2rem", md: "3rem" },
      fontWeight: 800,
      letterSpacing: "-0.02em",
      lineHeight: 1.1,
      mb: { xs: 3, md: 5 },
    }}
  >
    {children}
  </Typography>
);

// Fades and lifts a block in the first time it scrolls into view.
const Reveal = ({ children, delay = 0 }: { children: ReactNode; delay?: number }) => {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ ...SP.defaultSpatial, delay }}
    >
      {children}
    </motion.div>
  );
};

// Public home page at "/". Signed-in or not, the first screen carries the entry button;
// guests go to sign-in (keeping any ?redirect= a share page sent along), members go to their files.
const SoraHome = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const wide = useMediaQuery("(min-width:900px)");
  const reduce = useReducedMotion();
  const footerHtml = useAppSelector((state) => state.siteConfig.basic?.config?.custom_html?.headless_footer);
  const [scrolled, setScrolled] = useState(false);
  const dispatch = useAppDispatch();
  // The shop's public catalogue (what the admin has put on sale). No catalogue, no store section.
  const [vas, setVas] = useState<VasConfig | null>(null);
  useEffect(() => {
    dispatch(getVasConfig())
      .then((c) => setVas(c))
      .catch(() => setVas(null));
  }, [dispatch]);
  const products = vas?.enabled ? (vas.products ?? []).filter((p) => !p.disabled) : [];
  const sections: Section[] = [
    "features",
    ...(products.length > 0 ? (["store"] as const) : []),
    "faq",
    "opensource",
    "owner",
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // `to`: where to land after sign-in (the store sends people to the shop).
  const start = (to?: string) => {
    const redirect = to ?? params.get("redirect");
    if (SessionManager.currentLoginOrNull()) {
      navigate(redirect || "/home");
      return;
    }
    navigate(redirect ? "/session?redirect=" + encodeURIComponent(redirect) : "/session");
  };

  const jump = (id: string) => () =>
    document.getElementById("sora-" + id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });

  const frame = theme.m3.frame;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        "@supports (min-height: 100dvh)": { minHeight: "100dvh" },
        bgcolor: frame,
        color: theme.m3.onSurface,
        display: "flex",
        flexDirection: "column",
        overflowX: "clip",
      }}
    >
      <PageTitle />
      {/* The app frame locks body scrolling on desktop (its pages scroll inside the frame);
          this page is a normal document, so it scrolls the window again while mounted. */}
      <GlobalStyles styles={{ body: { overflowY: "auto !important" } }} />

      {/* Top app bar: transparent over the art, turns into a tonal surface once the page scrolls. */}
      <Box
        component="header"
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 10,
          pt: "env(safe-area-inset-top)",
          bgcolor: scrolled ? alpha(theme.m3.surfaceContainer, 0.86) : "transparent",
          // Over the artwork the bar keeps a soft wash of the page colour so its labels stay legible.
          backgroundImage: scrolled
            ? "none"
            : `linear-gradient(180deg, ${alpha(theme.m3.frame, 0.9)}, ${alpha(theme.m3.frame, 0)})`,
          backdropFilter: scrolled ? "blur(16px) saturate(1.4)" : "none",
          transition: "background-color 300ms var(--m3-spring-default-effects)",
        }}
      >
        <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: { xs: 60, md: 72 } }}>
          <Logo sx={{ maxHeight: 36, maxWidth: "40%", width: "auto" }} />
          <Box sx={{ flexGrow: 1 }} />
          {wide && (
            <Box component="nav" sx={{ display: "flex", gap: 0.5, mr: 1 }}>
              {sections.map((s) => (
                <ButtonBase
                  key={s}
                  onClick={jump(s)}
                  sx={{
                    height: 40,
                    px: 2,
                    borderRadius: "20px",
                    typography: "body2",
                    fontWeight: 600,
                    color: theme.m3.onSurfaceVariant,
                    transition: [
                      "background-color 200ms var(--m3-spring-default-effects)",
                      "border-radius 350ms var(--m3-spring-fast-spatial)",
                    ].join(", "),
                    "&:hover": { bgcolor: alpha(theme.m3.onSurface, 0.08), color: theme.m3.onSurface },
                    "&:active": { borderRadius: "10px" },
                  }}
                >
                  {t(`soraHome.${s}`)}
                </ButtonBase>
              ))}
            </Box>
          )}
          <AppearanceButton size="medium" />
          <LanguageSwitcher />
        </Container>
      </Box>

      {/* Hero: the artwork fills the first screen and melts into the page colour at its edges. */}
      <Box
        component="section"
        sx={{
          position: "relative",
          minHeight: wide ? "min(100svh, 900px)" : "auto",
          display: "flex",
          flexDirection: "column",
          justifyContent: wide ? "flex-end" : "flex-start",
          isolation: "isolate",
        }}
      >
        <Box
          sx={{
            position: wide ? "absolute" : "relative",
            inset: wide ? 0 : undefined,
            height: wide ? undefined : "min(72vw, 420px)",
            overflow: "hidden",
            zIndex: -1,
            // Bottom and left edges dissolve into the frame colour so the copy sits on calm ground.
            maskImage: wide
              ? "linear-gradient(180deg, #000 55%, transparent 98%)"
              : "linear-gradient(180deg, #000 62%, transparent)",
            WebkitMaskImage: wide
              ? "linear-gradient(180deg, #000 55%, transparent 98%)"
              : "linear-gradient(180deg, #000 62%, transparent)",
          }}
        >
          <motion.div
            initial={reduce ? false : { opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={SP.gentle}
            style={{ width: "100%", height: "100%" }}
          >
            <motion.img
              src={`${IMG}hero-1600.webp`}
              srcSet={HERO_SRCSET}
              sizes="100vw"
              alt={t("soraHome.heroAlt")}
              draggable={false}
              style={{
                display: "block",
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: wide ? "70% 30%" : "60% 30%",
              }}
            />
          </motion.div>
          {wide && (
            <Box
              sx={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(90deg, ${frame} 0%, ${alpha(frame, 0.92)} 26%, ${alpha(
                  frame,
                  0.35,
                )} 52%, transparent 70%)`,
              }}
            />
          )}
        </Box>

        <Container maxWidth="lg" sx={{ pb: wide ? 14 : 2, pt: wide ? 0 : 0, mt: wide ? 0 : -6 }}>
          <Box>
            <Box sx={{ maxWidth: 560 }}>
              <Typography
                component="h1"
                sx={{
                  fontSize: wide ? "clamp(5rem, 9vw, 8.5rem)" : "clamp(3.5rem, 17vw, 5rem)",
                  lineHeight: 0.92,
                  fontWeight: 800,
                  letterSpacing: "-0.035em",
                }}
              >
                <motion.span
                  style={{ display: "block" }}
                  initial={reduce ? false : { opacity: 0, y: 60 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SP.bouncy, delay: 0.05 }}
                >
                  {t("soraHome.brand")}
                </motion.span>
                <motion.span
                  style={{ display: "block", color: theme.m3.primary }}
                  initial={reduce ? false : { opacity: 0, y: 60 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SP.bouncy, delay: 0.14 }}
                >
                  {t("soraHome.brandLatin")}
                </motion.span>
              </Typography>
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...SP.defaultSpatial, delay: 0.26 }}
              >
                <Typography
                  sx={{
                    mt: { xs: 2, md: 3 },
                    fontSize: wide ? "1.375rem" : "1.0625rem",
                    lineHeight: 1.55,
                    fontWeight: 500,
                    color: theme.m3.onSurfaceVariant,
                    maxWidth: 440,
                  }}
                >
                  {t("soraHome.des")}
                </Typography>
              </motion.div>
              <motion.div
                initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ ...SP.bouncy, delay: 0.36 }}
                style={{ transformOrigin: "left center", display: "inline-block" }}
              >
                <HeroButton wide={wide} onClick={() => start()}>
                  {t("soraHome.start")}
                </HeroButton>
              </motion.div>
            </Box>
          </Box>
        </Container>
      </Box>

      <Showcase />
      <Features />
      {vas && products.length > 0 && <Store cfg={vas} products={products} onPick={() => start("/shop")} />}
      <Faq />
      <OpenSource
        title={
          <Reveal>
            <SectionTitle>{t("soraHome.opensource")}</SectionTitle>
          </Reveal>
        }
      />
      <Owner />

      <PoweredBy footerHtml={footerHtml} sx={{ pt: 6, pb: "calc(env(safe-area-inset-bottom) + 20px)" }} />
    </Box>
  );
};

// M3 Expressive large button. Pressing morphs the round shape toward square on the fast spatial
// spring; holding it squeezes a little further, and letting go springs back with a bounce.
const HeroButton = ({ wide, onClick, children }: { wide: boolean; onClick: () => void; children: ReactNode }) => {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const { pressed, held, handlers } = usePress();
  const h = wide ? 72 : 60;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      {...handlers}
      // Shares a view-transition name with the sign-in card: pressing it grows the
      // button into the card (M3 container transform).
      className="m3-vt-hero"
      animate={
        reduce
          ? undefined
          : { borderRadius: held ? 16 : pressed ? (wide ? 20 : 18) : h / 2, scale: held ? 0.95 : pressed ? 0.97 : 1 }
      }
      transition={SP.fastSpatial}
      style={{
        marginTop: wide ? 40 : 24,
        height: h,
        padding: `0 ${wide ? 48 : 36}px`,
        border: 0,
        cursor: "pointer",
        borderRadius: h / 2,
        background: theme.m3.primary,
        color: theme.m3.onPrimary,
        font: "inherit",
        fontSize: wide ? "1.375rem" : "1.125rem",
        fontWeight: 700,
        letterSpacing: "0.01em",
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {children}
    </motion.button>
  );
};

// A real screenshot of the files page, light or dark to match the page, in a plain window frame.
const Showcase = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const wide = useMediaQuery("(min-width:900px)");
  const dark = theme.palette.mode === "dark";
  const name = `${wide ? "shot-desktop" : "shot-phone"}-${dark ? "dark" : "light"}`;
  return (
    <Container maxWidth="lg" component="section" sx={{ pb: { xs: 4, md: 8 }, pt: { xs: 2, md: 0 } }}>
      <Reveal>
        <Box
          sx={{
            overflow: "hidden",
            maxWidth: wide ? "100%" : 360,
            mx: "auto",
            borderRadius: { xs: "28px", md: "32px" },
            border: `1px solid ${theme.m3.outlineVariant}`,
            bgcolor: theme.m3.surfaceContainer,
          }}
        >
          <Box
            component="img"
            src={`${IMG}${name}.webp`}
            alt={t("soraHome.shotAlt")}
            width={wide ? 1440 : 390}
            height={wide ? 900 : 844}
            loading="lazy"
            draggable={false}
            sx={{ display: "block", width: "100%", height: "auto" }}
          />
        </Box>
      </Reveal>
    </Container>
  );
};

// One feature tile: a tonal surface with its icon in an M3 shape. Pressing squeezes the tile's
// corners and morphs the shape; holding it turns the shape a little further.
const FeatureTile = ({ i, title, des }: { i: number; title: string; des: string }) => {
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, held, handlers } = usePress();
  const Icon = FEATURE_ICONS[i % FEATURE_ICONS.length];
  const palette = [
    [m.secondaryContainer, m.onSecondaryContainer, m.secondary, m.onSecondary],
    [m.tertiaryContainer, m.onTertiaryContainer, m.tertiary, m.onTertiary],
    [m.surfaceContainerHigh, m.onSurface, m.primary, m.onPrimary],
    [m.primaryContainer, m.onPrimaryContainer, m.primary, m.onPrimary],
  ][i % 4];
  return (
    <motion.div
      {...handlers}
      animate={reduce ? undefined : { borderRadius: pressed ? 16 : 28, scale: held ? 0.97 : 1 }}
      transition={SP.fastSpatial}
      style={{
        borderRadius: 28,
        background: palette[0],
        color: palette[1],
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        minWidth: 0,
        touchAction: "manipulation",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      <M3Shape
        shape={pressed ? FEATURE_PRESSED[i % FEATURE_PRESSED.length] : FEATURE_SHAPES[i % FEATURE_SHAPES.length]}
        turn={held ? 0.125 : 0}
        size={56}
        morph="fastSpatial"
        color={palette[2]}
      >
        <Icon sx={{ fontSize: 28, color: palette[3] }} />
      </M3Shape>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h3" sx={{ fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.25 }}>
          {title}
        </Typography>
        <Typography sx={{ mt: 0.75, fontSize: "1rem", lineHeight: 1.6, opacity: 0.86 }}>{des}</Typography>
      </Box>
    </motion.div>
  );
};

// Features: the sign-up allowance leads as a large tile with the amount set big; the rest sit
// beside it as tonal tiles. Phones stack them in one column.
const Features = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const items = t("soraHome.f", { returnObjects: true }) as [string, string][];
  const lead = usePress();
  if (!Array.isArray(items) || items.length === 0) return null;
  const [leadTitle, leadDes] = items[0];
  const amount = leadTitle.match(/\d+(\.\d+)?\s?[GMT]B/);
  const before = amount?.index !== undefined ? leadTitle.slice(0, amount.index).trim() : leadTitle;
  const after = amount?.index !== undefined ? leadTitle.slice(amount.index + amount[0].length).trim() : "";
  return (
    <Box component="section" id="sora-features" sx={{ scrollMarginTop: 80, py: { xs: 5, md: 8 } }}>
      <Container maxWidth="lg">
        <Reveal>
          <SectionTitle>{t("soraHome.features")}</SectionTitle>
        </Reveal>
        <Box
          sx={{
            display: "grid",
            gap: { xs: 1, md: 1.5 },
            gridTemplateColumns: {
              xs: "minmax(0,1fr)",
              sm: "repeat(2, minmax(0,1fr))",
              md: "minmax(0,5fr) repeat(2, minmax(0,4fr))",
            },
            gridTemplateRows: { md: "repeat(2, auto)" },
          }}
        >
          <Box sx={{ gridRow: { md: "span 2" }, gridColumn: { sm: "span 2", md: "auto" }, display: "flex" }}>
            <motion.div
              {...lead.handlers}
              animate={reduce ? undefined : { borderRadius: lead.pressed ? 20 : 36, scale: lead.held ? 0.98 : 1 }}
              transition={SP.fastSpatial}
              style={{
                flex: 1,
                borderRadius: 36,
                background: m.primary,
                color: m.onPrimary,
                padding: 28,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 24,
                position: "relative",
                overflow: "hidden",
                minHeight: 260,
                touchAction: "manipulation",
                userSelect: "none",
                WebkitUserSelect: "none",
              }}
            >
              <M3Shape
                shape={lead.pressed ? "verySunny" : "cookie12"}
                size={260}
                morph="defaultSpatial"
                color={alpha(m.onPrimary, 0.1)}
                sx={{ position: "absolute", right: -70, top: -70 }}
              />
              <Typography
                component="h3"
                sx={{ fontSize: { xs: "1.5rem", md: "1.75rem" }, fontWeight: 700, position: "relative" }}
              >
                {before}
              </Typography>
              <Box sx={{ position: "relative" }}>
                {amount && (
                  <Typography
                    component="p"
                    sx={{
                      // Capped by the viewport too, so large text settings never push it out of the tile.
                      fontSize: { xs: "min(5rem, 21vw)", md: "min(7rem, 8vw)" },
                      fontWeight: 800,
                      lineHeight: 0.9,
                      letterSpacing: "-0.04em",
                    }}
                  >
                    {amount[0]}
                    {after && (
                      <Box component="span" sx={{ fontSize: "0.3em", ml: 1.5, letterSpacing: 0 }}>
                        {after}
                      </Box>
                    )}
                  </Typography>
                )}
                <Typography sx={{ mt: 2, fontSize: "1.0625rem", lineHeight: 1.6, opacity: 0.9, maxWidth: 420 }}>
                  {leadDes}
                </Typography>
              </Box>
            </motion.div>
          </Box>
          {items.slice(1).map(([title, des], i) => (
            <FeatureTile key={title} i={i} title={title} des={des} />
          ))}
        </Box>
      </Container>
    </Box>
  );
};

// "100.0 GB" reads as "100 GB" on a price card.
const shortSize = (bytes: number) => sizeToString(bytes).replace(/\.0 /, " ");

// A product from the admin's catalogue. Highlighted products fill with primary. Pressing squeezes
// the card's corners and morphs its shape; a tap opens the shop.
const ProductTile = ({ cfg, p, onPick }: { cfg: VasConfig; p: VasProduct; onPick: () => void }) => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, held, handlers } = usePress();
  const hl = !!p.highlight;
  const bg = hl ? m.primary : m.surfaceContainerHigh;
  const fg = hl ? m.onPrimary : m.onSurface;
  const permanent = p.days >= 36500;
  return (
    <motion.div
      {...handlers}
      animate={reduce ? undefined : { borderRadius: pressed ? 16 : 28, scale: held ? 0.96 : pressed ? 0.98 : 1 }}
      transition={SP.fastSpatial}
      style={{
        borderRadius: 28,
        overflow: "hidden",
        height: "100%",
        background: bg,
        color: fg,
        position: "relative",
        isolation: "isolate",
      }}
    >
      <M3Shape
        shape={pressed ? "burst" : hl ? "cookie9" : "clover4"}
        turn={held ? 0.1 : 0}
        size={150}
        morph="defaultSpatial"
        color={hl ? alpha(m.onPrimary, 0.12) : m.surfaceContainerHighest}
        sx={{ position: "absolute", right: -40, bottom: -40, zIndex: -1 }}
      />
      <ButtonBase
        onClick={onPick}
        sx={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          justifyContent: "space-between",
          textAlign: "left",
          gap: 3,
          p: 3,
          borderRadius: "inherit",
          touchAction: "manipulation",
          "&.Mui-focusVisible": { outline: `3px solid ${hl ? m.onPrimary : m.secondary}`, outlineOffset: -6 },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: "1.125rem", fontWeight: 700, lineHeight: 1.3 }}>{p.name}</Typography>
          {p.type === "storage" && p.size ? (
            <Typography
              sx={{ mt: 1.5, fontSize: "min(3rem, 13vw)", fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em" }}
            >
              {shortSize(p.size)}
            </Typography>
          ) : null}
          <Typography sx={{ mt: 1, fontSize: "0.9375rem", fontWeight: 600, opacity: 0.86 }}>
            {permanent ? t("soraVas.permanent") : t("soraVas.validDays", { num: p.days })}
          </Typography>
          {(p.des ?? []).map((d, k) => (
            <Typography
              key={k}
              sx={{ mt: k === 0 ? 1.5 : 0.25, fontSize: "0.9375rem", lineHeight: 1.5, opacity: 0.86 }}
            >
              {d}
            </Typography>
          ))}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Box
            sx={{
              height: 44,
              px: 2.25,
              borderRadius: "22px",
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
              bgcolor: hl ? m.onPrimary : m.primary,
              color: hl ? m.primary : m.onPrimary,
              fontSize: "1.125rem",
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            {p.price > 0 ? vasPrice(cfg, p.price) : `${p.points} ${cfg.points_name}`}
            <ArrowForward sx={{ fontSize: 20 }} />
          </Box>
          {p.price > 0 && !!p.points && (
            <Typography sx={{ fontSize: "0.9375rem", fontWeight: 600, opacity: 0.86, whiteSpace: "nowrap" }}>
              {t("soraVas.orPoints", { num: p.points, name: cfg.points_name })}
            </Typography>
          )}
        </Box>
      </ButtonBase>
    </motion.div>
  );
};

// Store: the admin's products as an M3 Expressive uncontained carousel. Items snap as they scroll;
// near the leading edge an item narrows and rounds off as it leaves, the way carousel items
// change shape when scrolled.
const Store = ({ cfg, products, onPick }: { cfg: VasConfig; products: VasProduct[]; onPick: () => void }) => {
  const { t } = useTranslation("application");
  const reduce = useReducedMotion();
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rail.current;
    if (!el || reduce) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const left = el.getBoundingClientRect().left;
      Array.from(el.children).forEach((c) => {
        const r = (c as HTMLElement).getBoundingClientRect();
        // 0 while fully inside, up to 1 as the item slides out past the leading edge.
        const out = Math.min(1, Math.max(0, (left - r.left) / r.width));
        (c as HTMLElement).style.setProperty("--out", out.toFixed(3));
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduce, products.length]);

  return (
    <Box component="section" id="sora-store" sx={{ scrollMarginTop: 80, py: { xs: 5, md: 8 } }}>
      <Container maxWidth="lg">
        <Reveal>
          <SectionTitle>{t("soraHome.store")}</SectionTitle>
        </Reveal>
      </Container>
      <Container maxWidth="lg" disableGutters sx={{ px: { xs: 0, sm: 1 } }}>
        <Box
          ref={rail}
          role="list"
          sx={{
            // Phones scroll the carousel sideways; wide screens with a mouse get every product
            // in one row, with no hidden items to scroll for.
            display: { xs: "flex", md: "grid" },
            gridTemplateColumns: { md: "repeat(auto-fit, minmax(200px, 1fr))" },
            gap: 1,
            overflowX: { xs: "auto", md: "visible" },
            scrollSnapType: "x mandatory",
            scrollPaddingInline: { xs: "16px", sm: "16px" },
            px: 2,
            pb: 1,
            scrollbarWidth: "none",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          {products.map((p) => (
            <Box
              key={p.id}
              role="listitem"
              sx={{
                flex: "0 0 auto",
                width: { xs: "min(78vw, 300px)", md: "auto" },
                scrollSnapAlign: "start",
                transformOrigin: "100% 50%",
                transform: "scale(calc(1 - var(--out, 0) * 0.12))",
                opacity: "calc(1 - var(--out, 0) * 0.5)",
              }}
            >
              <ProductTile cfg={cfg} p={p} onPick={onPick} />
            </Box>
          ))}
        </Box>
      </Container>
    </Box>
  );
};

// FAQ as an M3 Expressive segmented list: rows 2dp apart on one tonal ground, the first and last
// rows with large outer corners. An open row lifts out of the list into a rounded primary
// container on the spatial spring; its arrow turns on the same spring.
const Faq = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const m = theme.m3;
  const items = t("soraHome.q", { returnObjects: true }) as [string, string][];
  const [open, setOpen] = useState<number | null>(null);
  if (!Array.isArray(items)) return null;
  const n = items.length;
  return (
    <Box component="section" id="sora-faq" sx={{ scrollMarginTop: 80, py: { xs: 5, md: 8 } }}>
      <Container
        maxWidth="lg"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,4fr) minmax(0,7fr)" },
          gap: { xs: 0, md: 6 },
          alignItems: "start",
        }}
      >
        <Box sx={{ position: { md: "sticky" }, top: { md: 120 } }}>
          <Reveal>
            <SectionTitle>{t("soraHome.faq")}</SectionTitle>
          </Reveal>
        </Box>
        <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          {items.map(([q, a], i) => {
            const on = open === i;
            const prevOn = open === i - 1;
            const nextOn = open === i + 1;
            const top = i === 0 || on || prevOn ? 28 : 6;
            const bottom = i === n - 1 || on || nextOn ? 28 : 6;
            return (
              <motion.div
                key={q}
                layout="position"
                animate={{
                  borderTopLeftRadius: top,
                  borderTopRightRadius: top,
                  borderBottomLeftRadius: bottom,
                  borderBottomRightRadius: bottom,
                  marginTop: on && i > 0 ? 10 : 0,
                  marginBottom: on && i < n - 1 ? 10 : 0,
                }}
                transition={SP.defaultSpatial}
                style={{
                  overflow: "hidden",
                  background: on ? m.primaryContainer : m.surfaceContainerHigh,
                  color: on ? m.onPrimaryContainer : m.onSurface,
                  transition: "background-color 150ms, color 150ms",
                }}
              >
                <ButtonBase
                  onClick={() => setOpen(on ? null : i)}
                  aria-expanded={on}
                  sx={{
                    width: "100%",
                    minHeight: 64,
                    px: 3,
                    py: 1.5,
                    gap: 2,
                    justifyContent: "space-between",
                    textAlign: "left",
                    "&.Mui-focusVisible": { outline: `2px solid ${m.secondary}`, outlineOffset: -4 },
                  }}
                >
                  <Typography sx={{ fontWeight: 700, fontSize: "1.0625rem" }}>{q}</Typography>
                  <motion.span
                    animate={{ rotate: on ? 180 : 0 }}
                    transition={SP.fastSpatial}
                    style={{ display: "flex", flexShrink: 0 }}
                  >
                    <ExpandMore />
                  </motion.span>
                </ButtonBase>
                <Collapse in={on} timeout={{ enter: 300, exit: 200 }}>
                  <Typography sx={{ px: 3, pb: 2.5, lineHeight: 1.7, opacity: 0.9 }}>{a}</Typography>
                </Collapse>
              </motion.div>
            );
          })}
        </Box>
      </Container>
    </Box>
  );
};

// A pill button in the owner card that squeezes toward square while pressed.
const OwnerButton = ({
  href,
  external,
  primary,
  icon,
  children,
}: {
  href: string;
  external?: boolean;
  primary?: boolean;
  icon?: ReactNode;
  children: ReactNode;
}) => {
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const { pressed, handlers } = usePress();
  return (
    <motion.a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener" } : {})}
      {...handlers}
      animate={reduce ? undefined : { borderRadius: pressed ? 12 : 26 }}
      transition={SP.fastSpatial}
      style={{
        height: 52,
        padding: "0 24px",
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        borderRadius: 26,
        textDecoration: "none",
        fontSize: "1rem",
        fontWeight: 600,
        background: primary ? m.tertiary : m.surfaceContainerLowest,
        color: primary ? m.onTertiary : m.onSurface,
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {icon}
      {children}
    </motion.a>
  );
};

const Owner = () => {
  const { t } = useTranslation("application");
  const theme = useTheme();
  const { pressed, handlers } = usePress();
  return (
    <Box component="section" id="sora-owner" sx={{ scrollMarginTop: 80, py: { xs: 5, md: 8 } }}>
      <Container maxWidth="lg">
        <Reveal>
          <SectionTitle>{t("soraHome.owner")}</SectionTitle>
        </Reveal>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "flex-start", sm: "center" },
            gap: { xs: 3, sm: 5 },
            p: { xs: 3, md: 5 },
            borderRadius: { xs: "32px", md: "48px" },
            bgcolor: theme.m3.tertiaryContainer,
            color: theme.m3.onTertiaryContainer,
          }}
        >
          <Box
            component="img"
            src={`${IMG}dev-256.webp`}
            width={160}
            height={160}
            alt={t("soraHome.ownerAvatarAlt")}
            draggable={false}
            {...handlers}
            sx={{
              width: { xs: 112, md: 160 },
              height: { xs: 112, md: 160 },
              flexShrink: 0,
              bgcolor: theme.m3.surfaceContainerLowest,
              clipPath: shapePolygon(pressed ? "clover8" : "cookie9"),
              transition: "clip-path 650ms var(--m3-spring-slow-spatial)",
              touchAction: "manipulation",
              userSelect: "none",
              "@media (hover: hover)": { "&:hover": { clipPath: shapePolygon("clover8") } },
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              component="h3"
              sx={{ fontSize: { xs: "2rem", md: "3rem" }, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.1 }}
            >
              {t("soraHome.ownerName")}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 3 }}>
              <OwnerButton href={OWNER_QQ} primary>
                {t("soraHome.openQQ")}
              </OwnerButton>
              <OwnerButton href={OWNER_HOME} external icon={<HomeOutlined />}>
                {t("soraHome.homepage")}
              </OwnerButton>
              <OwnerButton href={OWNER_BILIBILI} external>
                {t("soraHome.bilibili")}
              </OwnerButton>
            </Box>
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

export default SoraHome;
