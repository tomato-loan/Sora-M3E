import {
  alpha,
  Box,
  CircularProgress,
  Container,
  IconButton,
  Tooltip as MuiTooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTheme } from "@mui/material/styles";
import dayjs from "dayjs";
import { motion, useReducedMotion } from "motion/react";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { CSSTransition, SwitchTransition } from "react-transition-group";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, TooltipProps, XAxis, YAxis } from "recharts";
import { getDashboardSummary } from "../../../api/api.ts";
import { HomepageSummary } from "../../../api/dashboard.ts";
import { shapePolygon, ShapeName } from "../../../m3/shapes.ts";
import { SP } from "../../../m3/ui/springs.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import { SecondaryButton } from "../../Common/StyledComponents.tsx";
import TimeBadge from "../../Common/TimeBadge.tsx";
import BoxMultipleFilled from "../../Icons/BoxMultipleFilled.tsx";
import DocumentCopyFilled from "../../Icons/DocumentCopyFilled.tsx";
import PeopleFilled from "../../Icons/PeopleFilled.tsx";
import ShareFilled from "../../Icons/ShareFilled.tsx";
import PageContainer from "../../Pages/PageContainer.tsx";
import PageHeader from "../../Pages/PageHeader.tsx";
import ArrowClockwise from "../../Icons/ArrowClockwise.tsx";
import SiteUrlWarning from "./SiteUrlWarning.tsx";
import SoraEdition from "./SoraEdition.tsx";

// 空盒 Sora: the trend and total cards are M3 Expressive filled cards. The chart takes its
// colours from the theme, so it follows the light/dark mode and the chosen accent.
const Card = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => {
  const theme = useTheme();
  const m = theme.m3;
  return (
    <Box
      sx={{
        height: "100%",
        p: { xs: 2.5, md: 3 },
        borderRadius: { xs: "28px", md: "32px" },
        bgcolor: m.surfaceContainerLow,
        color: m.onSurface,
      }}
    >
      <Box
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, minHeight: 48, mb: 2 }}
      >
        <Typography component="h2" sx={{ fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.2 }}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
};

const Centered = ({ children }: { children: ReactNode }) => (
  <Box sx={{ height: "300px", display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</Box>
);

type Stat = { key: string; label: string; value: number; icon: ReactNode; shape: ShapeName; bg: string; fg: string };

// The four totals read as one connected group: big outer corners, small inner ones.
const StatTile = ({ stat, index, count, cols }: { stat: Stat; index: number; count: number; cols: number }) => {
  const theme = useTheme();
  const m = theme.m3;
  const reduce = useReducedMotion();
  const big = 24;
  const small = 6;
  const rows = Math.ceil(count / cols);
  const row = Math.floor(index / cols);
  const col = index % cols;
  const r = (top: boolean, left: boolean) =>
    (top ? row === 0 : row === rows - 1) && (left ? col === 0 : col === cols - 1) ? big : small;
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...SP.defaultSpatial, delay: reduce ? 0 : index * 0.05 }}
      style={{
        display: "flex",
        // Two tiles side by side on a phone: stack icon over figures so labels keep whole words.
        flexDirection: cols > 1 ? "column" : "row",
        alignItems: cols > 1 ? "flex-start" : "center",
        gap: cols > 1 ? 12 : 16,
        padding: "16px 18px",
        minWidth: 0,
        background: m.surfaceContainerHigh,
        borderRadius: `${r(true, true)}px ${r(true, false)}px ${r(false, false)}px ${r(false, true)}px`,
      }}
    >
      <Box
        sx={{
          width: 52,
          height: 52,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: stat.bg,
          color: stat.fg,
          clipPath: shapePolygon(stat.shape),
        }}
      >
        {stat.icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: "1.75rem",
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: "-0.01em",
            fontVariantNumeric: "tabular-nums",
            wordBreak: "break-all",
          }}
        >
          {stat.value.toLocaleString()}
        </Typography>
        <Typography sx={{ color: m.onSurfaceVariant, fontSize: "0.9375rem", wordBreak: "break-word" }}>
          {stat.label}
        </Typography>
      </Box>
    </motion.div>
  );
};

const ChartTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
  const theme = useTheme();
  const m = theme.m3;
  if (!active || !payload?.length) return null;
  return (
    <Box
      sx={{
        px: 2,
        py: 1.5,
        borderRadius: "16px",
        bgcolor: m.inverseSurface,
        color: m.inverseOnSurface,
        boxShadow: theme.shadows[3],
        minWidth: 120,
      }}
    >
      <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{label}</Typography>
      {payload.map((p) => (
        <Box key={p.dataKey as string} sx={{ display: "flex", alignItems: "center", gap: 1, lineHeight: 1.8 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: p.color, flexShrink: 0 }} />
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            {p.name}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
            {p.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

const Home = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const [summary, setSummary] = useState<HomepageSummary | undefined>();
  const [chartLoading, setChartLoading] = useState(false);
  const [siteUrlWarning, setSiteUrlWarning] = useState(false);
  // 空盒 Sora: refresh button + auto regenerate every 5 minutes (backend also
  // regenerates a cached summary older than 5 minutes on load).
  const [refreshing, setRefreshing] = useState(false);

  const loadSummary = useCallback((loadChart?: boolean, silent?: boolean) => {
    if (loadChart) {
      if (silent) {
        setRefreshing(true);
      } else {
        setChartLoading(true);
      }
    }
    dispatch(getDashboardSummary(loadChart))
      .then((r) => {
        setSummary(r);
        if (!loadChart) {
          const target = r.site_urls.find((site) => site == window.location.origin);
          if (!target) {
            setSiteUrlWarning(true);
          }
        }
      })
      .finally(() => {
        setChartLoading(false);
        setRefreshing(false);
      });
  }, []);

  useEffect(() => {
    loadSummary(false);
    const timer = setInterval(() => loadSummary(true, true), 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [loadSummary]);

  const m = theme.m3;
  const ms = summary?.metrics_summary;
  const series = [
    { key: "user", name: t("nav.users"), color: m.primary },
    { key: "file", name: t("nav.files"), color: m.tertiary },
    { key: "share", name: t("nav.shares"), color: m.secondary },
  ];
  const stats: Stat[] = ms
    ? [
        {
          key: "users",
          label: t("summary.totalUsers"),
          value: ms.user_total,
          icon: <PeopleFilled />,
          shape: "cookie9",
          bg: m.primaryContainer,
          fg: m.onPrimaryContainer,
        },
        {
          key: "files",
          label: t("summary.totalFilesAndFolders"),
          value: ms.file_total,
          icon: <DocumentCopyFilled />,
          shape: "softBurst",
          bg: m.tertiaryContainer,
          fg: m.onTertiaryContainer,
        },
        {
          key: "shares",
          label: t("summary.shareLinks"),
          value: ms.share_total,
          icon: <ShareFilled />,
          shape: "clover4",
          bg: m.secondaryContainer,
          fg: m.onSecondaryContainer,
        },
        {
          key: "blobs",
          label: t("summary.totalBlobs"),
          value: ms.entities_total,
          icon: <BoxMultipleFilled />,
          shape: "pentagon",
          bg: m.errorContainer,
          fg: m.onErrorContainer,
        },
      ]
    : [];
  // Side column on wide screens holds one tile per row; full width on phones fits two.
  const sideColumn = useMediaQuery(theme.breakpoints.up("md"));
  const tiny = useMediaQuery("(max-width:359.95px)");
  const statCols = sideColumn || tiny ? 1 : 2;

  const calculate = (
    <SecondaryButton onClick={() => loadSummary(true)}>{t("application:fileManager.calculate")}</SecondaryButton>
  );

  return (
    <PageContainer>
      <SiteUrlWarning
        open={siteUrlWarning}
        onClose={() => setSiteUrlWarning(false)}
        existingUrls={summary?.site_urls ?? []}
      />
      <Container maxWidth="xl">
        <PageHeader title={t("nav.summary")} />
        <Grid container spacing={2}>
          <Grid alignContent={"stretch"} item xs={12} md={8} lg={9}>
            <Card
              title={t("summary.trend")}
              action={
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                  <Typography variant={"body2"} sx={{ color: m.onSurfaceVariant, textAlign: "right" }}>
                    {ms?.generated_at && (
                      <Trans
                        i18nKey={"summary.generatedAt"}
                        ns={"dashboard"}
                        components={[<TimeBadge datetime={ms.generated_at} variant={"inherit"} />]}
                      />
                    )}
                  </Typography>
                  <MuiTooltip title={t("summary.refresh")}>
                    <span>
                      <IconButton
                        aria-label={t("summary.refresh")}
                        disabled={refreshing || chartLoading}
                        onClick={() => loadSummary(true, !!ms)}
                        sx={{
                          width: 48,
                          height: 48,
                          bgcolor: m.secondaryContainer,
                          color: m.onSecondaryContainer,
                          borderRadius: "24px",
                          transition: "border-radius 350ms var(--m3-spring-fast-spatial), background-color 150ms",
                          "&:hover": { bgcolor: alpha(m.onSecondaryContainer, 0.12) },
                          "&:active": { borderRadius: "14px" },
                          "&.Mui-disabled": { bgcolor: alpha(m.onSurface, 0.1) },
                        }}
                      >
                        {refreshing ? (
                          <CircularProgress size={18} color="inherit" />
                        ) : (
                          <ArrowClockwise fontSize={"small"} />
                        )}
                      </IconButton>
                    </span>
                  </MuiTooltip>
                </Box>
              }
            >
              <SwitchTransition>
                <CSSTransition
                  addEndListener={(node, done) => node.addEventListener("transitionend", done, false)}
                  classNames="fade"
                  key={`${!!ms}-${!!chartLoading}`}
                >
                  <Box>
                    {ms && (
                      <>
                        <ResponsiveContainer width="100%" height={280}>
                          <AreaChart
                            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                            data={ms.dates.map((i, d) => ({
                              name: dayjs(i).format("MM-DD"),
                              user: ms.users[d] ?? 0,
                              file: ms.files[d] ?? 0,
                              share: ms.shares[d] ?? 0,
                            }))}
                          >
                            <defs>
                              {series.map((s) => (
                                <linearGradient key={s.key} id={`sora-trend-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                                </linearGradient>
                              ))}
                            </defs>
                            <CartesianGrid vertical={false} stroke={m.outlineVariant} />
                            <XAxis
                              dataKey="name"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: m.onSurfaceVariant, fontSize: 12 }}
                              tickMargin={8}
                              minTickGap={16}
                            />
                            <YAxis
                              allowDecimals={false}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: m.onSurfaceVariant, fontSize: 12 }}
                              width={(() => {
                                const yAxisValue = [...(ms.users ?? []), ...(ms.files ?? []), ...(ms.shares ?? [])];
                                const yAxisUpperLimit = yAxisValue.length ? Math.max(...yAxisValue) / 0.8 - 1 : 0;
                                const yAxisDigits =
                                  yAxisUpperLimit > 1 ? Math.floor(Math.log10(yAxisUpperLimit)) + 1 : 1;
                                return 3 + yAxisDigits * 9;
                              })()}
                            />
                            <Tooltip
                              content={<ChartTooltip />}
                              cursor={{ stroke: m.outline, strokeWidth: 1, strokeDasharray: "4 4" }}
                            />
                            {series.map((s) => (
                              <Area
                                key={s.key}
                                name={s.name}
                                type="monotone"
                                dataKey={s.key}
                                stroke={s.color}
                                strokeWidth={3}
                                strokeLinecap="round"
                                fill={`url(#sora-trend-${s.key})`}
                                dot={false}
                                activeDot={{ r: 6, strokeWidth: 3, stroke: m.surfaceContainerLow, fill: s.color }}
                              />
                            ))}
                          </AreaChart>
                        </ResponsiveContainer>
                        <Box
                          component="ul"
                          sx={{
                            listStyle: "none",
                            m: 0,
                            mt: 2,
                            p: 0,
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 1,
                            justifyContent: "center",
                          }}
                        >
                          {series.map((s) => (
                            <Box
                              component="li"
                              key={s.key}
                              sx={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 1,
                                height: 32,
                                px: 1.5,
                                borderRadius: "16px",
                                bgcolor: m.surfaceContainerHigh,
                                fontSize: "0.875rem",
                                fontWeight: 600,
                              }}
                            >
                              <Box sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: s.color }} />
                              {s.name}
                            </Box>
                          ))}
                        </Box>
                      </>
                    )}
                    {chartLoading && (
                      <Centered>
                        <FacebookCircularProgress />
                      </Centered>
                    )}
                    {!ms?.generated_at && !chartLoading && <Centered>{calculate}</Centered>}
                  </Box>
                </CSSTransition>
              </SwitchTransition>
            </Card>
          </Grid>
          <Grid item xs={12} md={4} lg={3}>
            <Card title={t("summary.summary")}>
              <SwitchTransition>
                <CSSTransition
                  addEndListener={(node, done) => node.addEventListener("transitionend", done, false)}
                  classNames="fade"
                  key={`${!!ms}-${chartLoading}`}
                >
                  <Box>
                    {ms && (
                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: `repeat(${statCols}, minmax(0, 1fr))`,
                          gap: "4px",
                        }}
                      >
                        {stats.map((s, i) => (
                          <StatTile key={s.key} stat={s} index={i} count={stats.length} cols={statCols} />
                        ))}
                      </Box>
                    )}
                    {chartLoading && (
                      <Centered>
                        <FacebookCircularProgress />
                      </Centered>
                    )}
                    {!ms?.generated_at && !chartLoading && <Centered>{calculate}</Centered>}
                  </Box>
                </CSSTransition>
              </SwitchTransition>
            </Card>
          </Grid>
          {/* 空盒 Sora: the edition block (Sora on top, Cloudreve and its announcements below). */}
          <Grid item xs={12}>
            <SoraEdition summary={summary} />
          </Grid>
        </Grid>
      </Container>
    </PageContainer>
  );
};

export default Home;
