// 空盒 Sora batch F: 付费分享 — shown instead of the file list when a share
// must be bought (code 40083). Cash only via EPay since batch G (also anonymous
// when 匿名购买 is enabled; the purchase ticket is kept in localStorage).
import { LoadingButton } from "@mui/lab";
import { Box, Stack, Typography } from "@mui/material";
import { enqueueSnackbar } from "notistack";
import { QRCodeSVG } from "qrcode.react";
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { getShareInfo } from "../../../api/api.ts";
import { Share } from "../../../api/explorer.ts";
import { getVasConfig, VasConfig, vasPrice } from "../../../api/sora_e.ts";
import { getSoraShareOrder, purchaseSoraShare, SORA_PENDING_SHARE_ORDER, soraSaveTicket } from "../../../api/sora_f.ts";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { refreshFileList } from "../../../redux/thunks/filemanager.ts";
import SessionManager from "../../../session";
import CrUri from "../../../util/uri.ts";
import { DefaultCloseAction } from "../../Common/Snackbar/snackbar.tsx";
import { SecondaryButton } from "../../Common/StyledComponents.tsx";
import LockClosed from "../../Icons/LockClosed.tsx";
import { FmIndexContext } from "../FmIndexContext.tsx";

interface Pending {
  share: string;
  trade_no: string;
  ticket?: string;
}

const readPending = (): Pending | undefined => {
  try {
    return JSON.parse(localStorage.getItem(SORA_PENDING_SHARE_ORDER) ?? "null") ?? undefined;
  } catch (e) {
    return undefined;
  }
};

const SoraSharePurchase = () => {
  const { t } = useTranslation("application");
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const fmIndex = useContext(FmIndexContext);
  const path = useAppSelector((state) => state.fileManager[fmIndex].path);
  const [share, setShare] = useState<Share | undefined>();
  const [cfg, setCfg] = useState<VasConfig | undefined>();
  const [busy, setBusy] = useState<string | undefined>();
  const [qr, setQr] = useState<string | undefined>();
  const [waiting, setWaiting] = useState<Pending | undefined>();
  const login = SessionManager.currentLoginOrNull();

  const uri = path ? new CrUri(path) : undefined;
  const shareId = uri?.id() ?? "";
  const password = uri?.password() ?? "";

  useEffect(() => {
    if (!shareId) return;
    dispatch(getShareInfo(shareId, password))
      .then(setShare)
      .catch(() => {});
    dispatch(getVasConfig())
      .then(setCfg)
      .catch(() => {});
    // Coming back from the payment page.
    const q = new URLSearchParams(window.location.search);
    const p = readPending();
    if (q.get("sora_order") && p && p.trade_no == q.get("sora_order") && p.share == shareId) {
      setWaiting(p);
    }
  }, [shareId]);

  const unlocked = () => {
    localStorage.removeItem(SORA_PENDING_SHARE_ORDER);
    enqueueSnackbar({ message: t("soraF.purchased"), variant: "success", action: DefaultCloseAction });
    dispatch(refreshFileList(fmIndex));
  };

  useEffect(() => {
    if (!waiting) return;
    let n = 0;
    const timer = setInterval(() => {
      n++;
      if (n > 240) {
        clearInterval(timer);
        return;
      }
      dispatch(getSoraShareOrder(waiting.trade_no, waiting.ticket))
        .then((o) => {
          if (o.status == 1) {
            clearInterval(timer);
            if (waiting.ticket) soraSaveTicket(waiting.share, waiting.ticket);
            setWaiting(undefined);
            setQr(undefined);
            unlocked();
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [waiting]);

  const price = share?.price ?? 0;
  const canPay = !!login || !!cfg?.share_anon_purchase;
  const moneyOk = !!cfg && cfg.methods.length > 0 && canPay;

  const buy = (method: string) => {
    setBusy(method);
    const returnPath = window.location.pathname + window.location.search.replace(/[?&]sora_order=[^&]*/g, "");
    dispatch(purchaseSoraShare(shareId, method, password, returnPath))
      .then((r) => {
        if (r.purchased) {
          setBusy(undefined);
          unlocked();
          return;
        }
        if (r.order) {
          const p: Pending = { share: shareId, trade_no: r.order.trade_no, ticket: r.ticket || undefined };
          localStorage.setItem(SORA_PENDING_SHARE_ORDER, JSON.stringify(p));
          if (r.qrcode) {
            setQr(r.qrcode);
            setWaiting(p);
            setBusy(undefined);
            return;
          }
          if (r.pay_url) {
            window.location.assign(r.pay_url);
            return;
          }
        }
        setBusy(undefined);
      })
      .catch(() => setBusy(undefined));
  };

  const signIn = () => navigate("/?redirect=" + encodeURIComponent(window.location.pathname + window.location.search));

  return (
    <Box
      sx={{ textAlign: "center", maxWidth: 420 }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <LockClosed sx={{ fontSize: 60 }} color={"action"} />
      <Typography variant={"h6"} sx={{ mt: 1 }}>
        {t("soraF.paidShare")}
      </Typography>
      {share && (
        <Typography color={"text.secondary"} variant={"body2"} sx={{ wordBreak: "break-all" }}>
          {t("soraF.paidShareDes", { name: share.name ?? "", amount: cfg ? vasPrice(cfg, price) : "" })}
        </Typography>
      )}
      {qr ? (
        <Stack spacing={1} sx={{ alignItems: "center", mt: 2 }}>
          <Box sx={{ p: 1, bgcolor: "#fff", borderRadius: 1 }}>
            <QRCodeSVG value={qr} size={180} />
          </Box>
          <Typography variant={"body2"} color={"text.secondary"}>
            {t("soraF.scanToPay")}
          </Typography>
        </Stack>
      ) : waiting ? (
        <Typography variant={"body2"} color={"text.secondary"} sx={{ mt: 2 }}>
          {t("soraF.waitingPayment")}
        </Typography>
      ) : (
        <Stack spacing={1} sx={{ mt: 3, alignItems: "center" }}>
          {moneyOk &&
            price > 0 &&
            cfg?.methods.map((m) => (
              <LoadingButton
                key={m.id}
                variant={"contained"}
                loading={busy == m.id}
                disabled={!!busy}
                onClick={() => buy(m.id)}
              >
                <span>
                  {t("soraF.payWith", {
                    method: t(`soraVas.method_${m.id}`),
                    amount: cfg ? vasPrice(cfg, price) : "",
                  })}
                </span>
              </LoadingButton>
            ))}
          {cfg && canPay && cfg.methods.length == 0 && (
            <Typography variant={"body2"} color={"text.secondary"}>
              {t("soraVas.noMethod")}
            </Typography>
          )}
          {!login && (
            <SecondaryButton variant={"contained"} color={"inherit"} onClick={signIn}>
              {t("soraHome.goHome")}
            </SecondaryButton>
          )}
        </Stack>
      )}
    </Box>
  );
};

export default SoraSharePurchase;
