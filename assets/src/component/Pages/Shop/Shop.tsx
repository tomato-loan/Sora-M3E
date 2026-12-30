// 空盒 Sora: 商店 (shop) — storage packs, memberships, points, redeem codes, orders.
import {
  Alert,
  Box,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Container,
  DialogContent,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Radio,
  RadioGroup,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  alpha,
  useTheme,
} from "@mui/material";
import { LoadingButton } from "@mui/lab";
import dayjs from "dayjs";
import { enqueueSnackbar } from "notistack";
import { useQueryState } from "nuqs";
import { QRCodeSVG } from "qrcode.react";
import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  cancelVasOrder,
  createVasOrder,
  getVasConfig,
  getVasMe,
  getVasOrder,
  getVasOrders,
  getVasPointsLog,
  previewVasCode,
  redeemVasCode,
  VasCodePreview,
  VasConfig,
  VasMe,
  VasOrder,
  vasOrderAmount,
  VasPointsLog,
  vasPrice,
  VasProduct,
} from "../../../api/sora_e.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { updateUserCapacity } from "../../../redux/thunks/filemanager.ts";
import { sizeToString } from "../../../util";
import { formatLocalTime } from "../../../util/datetime.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import ResponsiveTabs, { Tab } from "../../Common/ResponsiveTabs.tsx";
import { DefaultCloseAction } from "../../Common/Snackbar/snackbar.tsx";
import { DenseFilledTextField, SecondaryButton, StyledTableContainerPaper } from "../../Common/StyledComponents.tsx";
import DraggableDialog from "../../Dialogs/DraggableDialog.tsx";
import PageContainer from "../PageContainer.tsx";
import Nothing from "../../Common/Nothing.tsx";
import { M3Shape } from "../../../m3/ui/Shape.tsx";
import { cardShapes } from "../../../m3/ui/cardShapes.ts";
import PageHeader, { PageTabQuery } from "../PageHeader.tsx";
import { VasStatusChip } from "./VasStatusChip.tsx";

const fmtTime = (s: number) => formatLocalTime(dayjs.unix(s));

export const useMethodName = (cfg?: VasConfig) => {
  const { t } = useTranslation();
  return (m: string) =>
    ["alipay", "wxpay", "qqpay", "points", "redeem", "admin"].includes(m)
      ? t(`soraVas.method_${m}`, { name: cfg?.points_name ?? "" })
      : m;
};


// The amount inside a sentence ("容量包共 100.0 GB，1 个在用") is set larger than the words around it.
const emphasizeSize = (text: string, size: string) => {
  const i = text.indexOf(size);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <Box component="span" sx={{ fontSize: "1.75em", fontWeight: 800, lineHeight: 1, whiteSpace: "nowrap", mx: 0.25 }}>
        {size}
      </Box>
      {text.slice(i + size.length)}
    </>
  );
};

// Balance, storage packs and membership as one M3 Expressive connected group: tiles 2dp apart,
// the outer corners large, the inner corners small. The balance tile leads in primary; the
// others are tonal. On phones the tiles stack and connect top to bottom.
const Wallet = ({ me, pointsName }: { me: VasMe; pointsName: string }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const m = theme.m3;
  const tiles: { key: string; node: ReactNode; bg: string; fg: string }[] = [
    {
      key: "points",
      bg: m.primary,
      fg: m.onPrimary,
      node: (
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0, position: "relative" }}>
          <Typography
            component="span"
            sx={{ fontSize: { xs: "3rem", md: "3.5rem" }, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em" }}
          >
            {me.points}
          </Typography>
          <Typography component="span" sx={{ fontSize: "1.125rem", fontWeight: 700 }}>
            {pointsName}
          </Typography>
        </Box>
      ),
    },
  ];
  if (me.pack_total > 0) {
    const size = sizeToString(me.pack_total);
    tiles.push({
      key: "packs",
      bg: m.secondaryContainer,
      fg: m.onSecondaryContainer,
      node: (
        <Typography sx={{ fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.4 }}>
          {emphasizeSize(t("soraVas.packTotal", { size, num: me.packs.length }), size)}
        </Typography>
      ),
    });
  }
  if (me.subscription) {
    tiles.push({
      key: "sub",
      bg: m.tertiaryContainer,
      fg: m.onTertiaryContainer,
      node: (
        <Typography sx={{ fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.4 }}>
          {t("soraVas.subscription", {
            group: me.subscription.group_name,
            time: fmtTime(me.subscription.expires_at),
          })}
        </Typography>
      ),
    });
  }
  const n = tiles.length;
  const R = 28;
  const r = 8;
  // Corner radii for tile i in a row (wide) or a column (phone).
  const corners = (i: number, row: boolean) => {
    const first = i === 0;
    const last = i === n - 1;
    return row
      ? `${first ? R : r}px ${last ? R : r}px ${last ? R : r}px ${first ? R : r}px`
      : `${first ? R : r}px ${first ? R : r}px ${last ? R : r}px ${last ? R : r}px`;
  };
  return (
    <Box
      sx={{
        display: "grid",
        gap: "2px",
        mb: 2,
        gridTemplateColumns: { xs: "minmax(0,1fr)", sm: n > 1 ? `minmax(0,1.15fr) repeat(${n - 1}, minmax(0,1fr))` : "minmax(0,1fr)" },
        // A lone balance tile stays tile-sized instead of stretching into a banner.
        maxWidth: { sm: n === 1 ? 440 : "none" },
      }}
    >
      {tiles.map((tile, i) => (
        <Box
          key={tile.key}
          sx={{
            position: "relative",
            overflow: "hidden",
            minHeight: { xs: i === 0 ? 104 : 72, sm: 120 },
            display: "flex",
            alignItems: i === 0 ? "flex-end" : "center",
            px: 3,
            py: 2.5,
            bgcolor: tile.bg,
            color: tile.fg,
            borderRadius: { xs: corners(i, false), sm: corners(i, true) },
            animation: "m3-rise 600ms var(--m3-spring-default-spatial) both",
            animationDelay: `${i * 40}ms`,
          }}
        >
          {i === 0 && (
            <M3Shape
              shape="cookie9"
              size={148}
              color={alpha(tile.fg, 0.12)}
              sx={{ position: "absolute", right: -28, top: -36 }}
            />
          )}
          {tile.node}
        </Box>
      ))}
    </Box>
  );
};

interface BuyTarget {
  product: VasProduct | "points";
}

const BuyDialog = ({
  cfg,
  me,
  target,
  onClose,
  onDone,
}: {
  cfg: VasConfig;
  me?: VasMe;
  target: BuyTarget;
  onClose: () => void;
  onDone: () => void;
}) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const methodName = useMethodName(cfg);
  const isPoints = target.product == "points";
  const p = target.product as VasProduct;
  const [qty, setQty] = useState(isPoints ? 100 : 1);
  const methods = useMemo(() => {
    const m = cfg.methods.map((x) => x.id);
    // 空盒 Sora: points top-up is paid by EPay; only drop money methods for points-only products
    if (!isPoints && !(p.price > 0)) m.splice(0, m.length);
    if (!isPoints && p.points && p.points > 0) m.push("points");
    return m;
  }, [cfg, target]);
  const [method, setMethod] = useState(methods[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<{ code: string; order: VasOrder } | undefined>();

  const unitMoney = isPoints ? cfg.points_price : p.price;
  const total = method == "points" ? `${(p.points ?? 0) * qty} ${cfg.points_name}` : vasPrice(cfg, unitMoney * qty);
  const enough = method != "points" || (me?.points ?? 0) >= (p.points ?? 0) * qty;

  useEffect(() => {
    if (!qr) return;
    const timer = setInterval(() => {
      dispatch(getVasOrder(qr.order.trade_no))
        .then((o) => {
          if (o.status == 1) {
            clearInterval(timer);
            enqueueSnackbar({ message: t("soraVas.paySuccess"), variant: "success", action: DefaultCloseAction });
            onDone();
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [qr]);

  const submit = () => {
    if (!method || qty < 1) return;
    setBusy(true);
    dispatch(createVasOrder(isPoints ? "points" : p.id, qty, method))
      .then((r) => {
        if (method == "points") {
          enqueueSnackbar({ message: t("soraVas.paySuccess"), variant: "success", action: DefaultCloseAction });
          onDone();
          return;
        }
        if (r.pay_url) {
          window.location.assign(r.pay_url);
          return;
        }
        if (r.qrcode) setQr({ code: r.qrcode, order: r.order });
        setBusy(false);
      })
      .catch(() => setBusy(false));
  };

  return (
    <DraggableDialog
      title={qr ? t("soraVas.scanToPay") : t("soraVas.confirmPurchase")}
      showActions
      showCancel
      hideOk={!!qr}
      okText={t("soraVas.payNow")}
      loading={busy}
      disabled={!method || !enough || qty < 1}
      onAccept={submit}
      dialogProps={{ open: true, onClose, fullWidth: true, maxWidth: "xs" }}
    >
      <DialogContent>
        {qr ? (
          <Stack spacing={2} sx={{ alignItems: "center" }}>
            <Box sx={{ p: 1, bgcolor: "#fff", borderRadius: 1 }}>
              <QRCodeSVG value={qr.code} size={200} />
            </Box>
            <Typography variant={"body2"} color={"text.secondary"}>
              {t("soraVas.waitingPayment", { amount: vasOrderAmount(cfg, qr.order) })}
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Typography variant={"subtitle1"}>{isPoints ? cfg.points_name : p.name}</Typography>
            <DenseFilledTextField
              label={isPoints ? t("soraVas.pointsQty", { name: cfg.points_name }) : t("soraVas.qty")}
              type={"number"}
              value={qty}
              slotProps={{ htmlInput: { min: 1, max: isPoints ? 10000000 : 120 } }}
              onChange={(e) => setQty(parseInt(e.target.value) || 0)}
              helperText={
                isPoints
                  ? t("soraVas.pointsUnitPrice", { price: vasPrice(cfg, cfg.points_price), name: cfg.points_name })
                  : t("soraVas.qtyDes", { days: p.days * Math.max(qty, 1) })
              }
            />
            {methods.length == 0 ? (
              <Alert severity={"warning"}>{t("soraVas.noMethod")}</Alert>
            ) : (
              <RadioGroup value={method} onChange={(e) => setMethod(e.target.value)}>
                {methods.map((m) => (
                  <FormControlLabel
                    key={m}
                    value={m}
                    control={<Radio size={"small"} />}
                    label={
                      m == "points"
                        ? `${methodName(m)} (${t("soraVas.balance", { num: me?.points ?? 0 })})`
                        : methodName(m)
                    }
                  />
                ))}
              </RadioGroup>
            )}
            <Typography variant={"h6"}>{t("soraVas.total", { total })}</Typography>
            {!enough && <Alert severity={"warning"}>{t("soraVas.notEnoughPoints", { name: cfg.points_name })}</Alert>}
          </Stack>
        )}
      </DialogContent>
    </DraggableDialog>
  );
};

const ProductCard = ({ cfg, p, onBuy }: { cfg: VasConfig; p: VasProduct; onBuy: () => void }) => {
  const { t } = useTranslation();
  return (
    <Card
      variant={"elevation"}
      sx={{
        height: "100%",
        position: "relative",
        overflow: "hidden",
        isolation: "isolate",
        borderRadius: "28px",
        bgcolor: (theme) => (p.highlight ? theme.m3.primaryContainer : theme.m3.surfaceContainer),
        color: (theme) => (p.highlight ? theme.m3.onPrimaryContainer : undefined),
        transition: "border-radius 420ms var(--m3-spring-fast-spatial), transform 420ms var(--m3-spring-fast-spatial)",
        "&:hover": { borderRadius: "40px" },
        "&:active": { borderRadius: "20px", transform: "scale(0.98)" },
        "&:hover .m3-card-shape": { rotate: "45deg", scale: "1.12" },
        animation: "m3-item-in 620ms var(--m3-spring-default-spatial) both",
      }}
    >
      <M3Shape
        className="m3-card-shape"
        shape={cardShapes(p.name)[0]}
        size={120}
        color={p.highlight ? "var(--m3-primary)" : "var(--m3-surface-container-highest)"}
        sx={{
          position: "absolute",
          right: -28,
          bottom: -28,
          zIndex: -1,
          opacity: p.highlight ? 0.35 : 1,
          transition: "rotate 600ms var(--m3-spring-default-spatial), scale 600ms var(--m3-spring-default-spatial)",
        }}
      />
      <CardActionArea onClick={onBuy} sx={{ height: "100%", display: "flex", alignItems: "stretch", justifyContent: "flex-start", flexDirection: "column" }}>
        <CardContent sx={{ width: "100%", p: 3 }}>
          <Stack direction={"row"} spacing={1} sx={{ alignItems: "center", mb: 1 }}>
            <Typography variant={"h6"} sx={{ flexGrow: 1 }} noWrap>
              {p.name}
            </Typography>
            {p.chip && <Chip size={"small"} color={"primary"} label={p.chip} />}
          </Stack>
          <Typography variant={"h3"} color={p.highlight ? "inherit" : "primary"} sx={{ fontWeight: 800, letterSpacing: "-0.02em", my: 0.5 }}>
            {p.price > 0 ? vasPrice(cfg, p.price) : `${p.points} ${cfg.points_name}`}
          </Typography>
          {p.price > 0 && !!p.points && (
            <Typography variant={"body2"} sx={{ opacity: 0.78 }}>
              {t("soraVas.orPoints", { num: p.points, name: cfg.points_name })}
            </Typography>
          )}
          <Typography variant={"body2"} sx={{ mt: 1 }}>
            {p.type == "storage" ? `${sizeToString(p.size ?? 0)}，` : ""}
            {p.days >= 36500 ? t("soraVas.permanent") : t("soraVas.validDays", { num: p.days })}
          </Typography>
          {(p.des ?? []).map((d, i) => (
            <Typography key={i} variant={"body2"} sx={{ opacity: 0.78 }}>
              {d}
            </Typography>
          ))}
        </CardContent>
      </CardActionArea>
    </Card>
  );
};

const RedeemPanel = ({ cfg, onDone }: { cfg: VasConfig; onDone: () => void }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<VasCodePreview | undefined>();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const check = () => {
    setErr("");
    setPreview(undefined);
    if (!code.trim()) return;
    setBusy(true);
    dispatch(previewVasCode(code))
      .then(setPreview)
      .catch((e) => setErr(e?.code == 404 ? t("soraVas.codeInvalid") : e?.message ?? String(e)))
      .finally(() => setBusy(false));
  };
  const redeem = () => {
    setBusy(true);
    dispatch(redeemVasCode(code.trim()))
      .then(() => {
        enqueueSnackbar({ message: t("soraVas.redeemSuccess"), variant: "success", action: DefaultCloseAction });
        setCode("");
        setPreview(undefined);
        onDone();
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  };
  const content = preview
    ? preview.kind == "points"
      ? `${preview.qty} ${cfg.points_name}`
      : `${preview.name}${preview.kind == "storage" ? ` ${sizeToString(preview.product.size ?? 0)}` : ""}，${t(
          "soraVas.validDays",
          { num: preview.product.days * preview.qty },
        )}`
    : "";
  return (
    <Box sx={{ maxWidth: 520 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <DenseFilledTextField
          fullWidth
          placeholder={t("soraVas.codePlaceholder")}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setPreview(undefined);
          }}
          onKeyDown={(e) => e.key == "Enter" && check()}
          inputProps={{ "aria-label": "redeem-code", style: { fontFamily: "monospace" } }}
        />
        <LoadingButton variant={"contained"} loading={busy && !preview} onClick={check} sx={{ flexShrink: 0 }}>
          <span>{t("soraVas.checkCode")}</span>
        </LoadingButton>
      </Stack>
      {err && (
        <Alert severity={"error"} sx={{ mt: 2 }}>
          {err}
        </Alert>
      )}
      {preview && (
        <Alert
          severity={preview.used_up || preview.expired ? "warning" : "info"}
          sx={{ mt: 2 }}
          action={
            !preview.used_up &&
            !preview.expired && (
              <LoadingButton loading={busy} onClick={redeem} color={"inherit"} size={"small"}>
                <span>{t("soraVas.redeem")}</span>
              </LoadingButton>
            )
          }
        >
          {preview.used_up
            ? t("soraVas.codeUsedUp")
            : preview.expired
              ? t("soraVas.codeExpired")
              : t("soraVas.codeContent", { content })}
        </Alert>
      )}
    </Box>
  );
};

const PointsPanel = ({ cfg, me, onBuy }: { cfg: VasConfig; me?: VasMe; onBuy: () => void }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [logs, setLogs] = useState<VasPointsLog[] | undefined>();
  useEffect(() => {
    dispatch(getVasPointsLog(1, 50))
      .then((r) => setLogs(r.logs))
      .catch(() => setLogs([]));
  }, [me]);
  return (
    <Stack spacing={2}>
      <Stack direction={"row"} spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography variant={"h5"}>{t("soraVas.balance", { num: me?.points ?? 0 })}</Typography>
        {cfg.points_price > 0 && cfg.methods.length > 0 && (
          <SecondaryButton variant={"contained"} onClick={onBuy}>
            {t("soraVas.buyPoints", { name: cfg.points_name })}
          </SecondaryButton>
        )}
      </Stack>
      {cfg.checkin_points > 0 && (
        <Typography variant={"body2"} color={"text.secondary"}>
          {t("soraVas.checkinHint", { num: cfg.checkin_points, name: cfg.points_name })}
        </Typography>
      )}
      <Typography variant={"subtitle1"}>{t("soraVas.pointsLog", { name: cfg.points_name })}</Typography>
      {!logs && <Skeleton variant={"rounded"} height={60} />}
      {logs && logs.length == 0 && (
        <Nothing size={0.6} primary={t("soraVas.noRecords")} />
      )}
      {logs && logs.length > 0 && (
        <List dense disablePadding>
          {logs.map((l) => (
            <ListItem key={l.id} divider disableGutters>
              <ListItemText
                primary={t(`soraVas.reason_${l.reason}`, { defaultValue: l.reason })}
                secondary={
                  <>
                    {fmtTime(l.created_at)}
                    {l.ref && (
                      <Typography
                        component={"span"}
                        variant={"caption"}
                        color={"text.disabled"}
                        sx={{ display: "block", fontFamily: "monospace", wordBreak: "break-all" }}
                      >
                        {l.ref}
                      </Typography>
                    )}
                  </>
                }
              />
              <Typography variant={"body2"} color={l.delta > 0 ? "success.main" : "error.main"} sx={{ ml: 1 }}>
                {l.delta > 0 ? `+${l.delta}` : l.delta}
              </Typography>
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
};

const OrdersPanel = ({ cfg }: { cfg: VasConfig }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const methodName = useMethodName(cfg);
  const [orders, setOrders] = useState<VasOrder[] | undefined>();
  const load = useCallback(() => {
    dispatch(getVasOrders(1, 50))
      .then((r) => setOrders(r.orders))
      .catch(() => setOrders([]));
  }, [dispatch]);
  useEffect(() => load(), [load]);
  if (!orders) return <Skeleton variant={"rounded"} height={80} />;
  if (orders.length == 0)
    return (
      <Nothing size={0.8} primary={t("soraVas.noOrders")} />
    );
  return (
    <TableContainer component={StyledTableContainerPaper}>
      <Table size={"small"} sx={{ minWidth: 640 }}>
        <TableHead>
          <TableRow>
            <TableCell>{t("soraVas.orderName")}</TableCell>
            <TableCell>{t("soraVas.amount")}</TableCell>
            <TableCell>{t("soraVas.method")}</TableCell>
            <TableCell>{t("soraVas.status")}</TableCell>
            <TableCell>{t("soraVas.time")}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {orders.map((o) => (
            <TableRow key={o.id}>
              <TableCell>
                <Typography variant={"body2"}>{o.name}</Typography>
                <Typography variant={"caption"} color={"text.secondary"} sx={{ fontFamily: "monospace" }}>
                  {o.trade_no}
                </Typography>
              </TableCell>
              <TableCell>{vasOrderAmount(cfg, o)}</TableCell>
              <TableCell>{methodName(o.method)}</TableCell>
              <TableCell>
                <VasStatusChip status={o.status} />
              </TableCell>
              <TableCell sx={{ whiteSpace: "nowrap" }}>{fmtTime(o.paid_at || o.created_at)}</TableCell>
              <TableCell align={"right"}>
                {o.status == 0 && (
                  <SecondaryButton
                    size={"small"}
                    onClick={() =>
                      dispatch(cancelVasOrder(o.trade_no))
                        .then(load)
                        .catch(() => {})
                    }
                  >
                    {t("soraVas.cancel")}
                  </SecondaryButton>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

enum ShopTab {
  Storage = "storage",
  Group = "group",
  Points = "points",
  Redeem = "redeem",
  Orders = "orders",
}

const Shop = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [tab, setTab] = useQueryState(PageTabQuery);
  const [cfg, setCfg] = useState<VasConfig | undefined>();
  const [me, setMe] = useState<VasMe | undefined>();
  const [buy, setBuy] = useState<BuyTarget | undefined>();
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => {
    dispatch(getVasMe())
      .then(setMe)
      .catch(() => {});
    dispatch(updateUserCapacity(0));
    setVersion((v) => v + 1);
  }, [dispatch]);

  useEffect(() => {
    dispatch(getVasConfig())
      .then((c) => {
        setCfg(c);
        if (c.enabled)
          dispatch(getVasMe())
            .then(setMe)
            .catch(() => {});
      })
      .catch(() => setCfg({ enabled: false } as VasConfig));
  }, []);

  const tabs: Tab<ShopTab>[] = useMemo(
    () => [
      { label: t("soraVas.tabStorage"), value: ShopTab.Storage },
      { label: t("soraVas.tabGroup"), value: ShopTab.Group },
      { label: cfg?.points_name || t("soraVas.tabPoints"), value: ShopTab.Points },
      { label: t("soraVas.tabRedeem"), value: ShopTab.Redeem },
      { label: t("soraVas.tabOrders"), value: ShopTab.Orders },
    ],
    [t, cfg],
  );

  if (!cfg) {
    return (
      <Box sx={{ pt: 12, display: "flex", justifyContent: "center" }}>
        <FacebookCircularProgress />
      </Box>
    );
  }
  const current = (tab as ShopTab) || ShopTab.Storage;
  const list = (type: "storage" | "group") => {
    const ps = cfg.products.filter((p) => p.type == type);
    if (ps.length == 0)
      return (
        <Nothing size={0.8} primary={t("soraVas.noProducts")} />
      );
    return (
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" },
        }}
      >
        {ps.map((p) => (
          <ProductCard key={p.id} cfg={cfg} p={p} onBuy={() => setBuy({ product: p })} />
        ))}
      </Box>
    );
  };

  return (
    <PageContainer>
      <Container maxWidth="lg">
        <PageHeader title={t("soraVas.shop")} />
        {!cfg.enabled ? (
          <Alert severity={"info"}>{t("soraVas.disabled")}</Alert>
        ) : (
          <>
            {me && <Wallet me={me} pointsName={cfg.points_name} />}
            <ResponsiveTabs value={current} onChange={(_e, v) => setTab(v)} tabs={tabs} />
            <Box sx={{ mt: 2 }} key={`${current}-${version}`}>
              {current == ShopTab.Storage && (
                <Stack spacing={2}>
                  {list("storage")}
                  {me && me.packs.length > 0 && (
                    <>
                      <Typography variant={"subtitle1"}>{t("soraVas.myPacks")}</Typography>
                      <List dense disablePadding>
                        {me.packs.map((pk) => (
                          <ListItem key={pk.id} divider disableGutters>
                            <ListItemText
                              primary={`${pk.name}，${sizeToString(pk.size)}`}
                              secondary={
                                pk.expires_at - pk.created_at >= 36500 * 86400
                                  ? t("soraVas.permanent")
                                  : t("soraVas.expiresAt", { time: fmtTime(pk.expires_at) })
                              }
                            />
                          </ListItem>
                        ))}
                      </List>
                    </>
                  )}
                </Stack>
              )}
              {current == ShopTab.Group && list("group")}
              {current == ShopTab.Points && (
                <PointsPanel cfg={cfg} me={me} onBuy={() => setBuy({ product: "points" })} />
              )}
              {current == ShopTab.Redeem && <RedeemPanel cfg={cfg} onDone={refresh} />}
              {current == ShopTab.Orders && <OrdersPanel cfg={cfg} />}
            </Box>
          </>
        )}
        {buy && (
          <BuyDialog
            cfg={cfg}
            me={me}
            target={buy}
            onClose={() => setBuy(undefined)}
            onDone={() => {
              setBuy(undefined);
              refresh();
            }}
          />
        )}
      </Container>
    </PageContainer>
  );
};

export default Shop;
