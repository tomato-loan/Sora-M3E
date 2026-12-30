// 空盒 Sora: EPay return_url page — forwards the signed parameters, then polls the order.
import { Alert, Box, Button, Container, Stack, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { getVasConfig, getVasOrder, sendVasReturn, VasConfig, VasOrder, vasOrderAmount } from "../../../api/sora_e.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { updateUserCapacity } from "../../../redux/thunks/filemanager.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import PageContainer from "../PageContainer.tsx";
import PageHeader from "../PageHeader.tsx";
import { VasStatusChip } from "./VasStatusChip.tsx";

const ShopResult = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [cfg, setCfg] = useState<VasConfig | undefined>();
  const [order, setOrder] = useState<VasOrder | undefined>();
  const [error, setError] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = new URLSearchParams(window.location.search);
    const params: Record<string, string> = {};
    q.forEach((v, k) => (params[k] = v));
    delete params.order; // our own marker, not part of the gateway signature
    const ourNo = q.get("order") || q.get("out_trade_no") || "";
    dispatch(getVasConfig())
      .then(setCfg)
      .catch(() => {});
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      tries++;
      dispatch(getVasOrder(ourNo))
        .then((o) => {
          setOrder(o);
          if (o.status == 1) {
            dispatch(updateUserCapacity(0));
            return;
          }
          if (o.status == 0 && tries < 40) timer = setTimeout(poll, 3000);
          else if (o.status == 0) setTimedOut(true);
        })
        .catch(() => setError(true));
    };
    const first = params.sign ? dispatch(sendVasReturn(params)).catch(() => {}) : Promise.resolve();
    first.finally(poll);
    return () => clearTimeout(timer);
  }, []);

  return (
    <PageContainer>
      <Container maxWidth="sm">
        <PageHeader title={t("soraVas.payResult")} />
        {error && <Alert severity={"error"}>{t("soraVas.orderNotFound")}</Alert>}
        {!error && !order && (
          <Box sx={{ pt: 8, display: "flex", justifyContent: "center" }}>
            <FacebookCircularProgress />
          </Box>
        )}
        {order && (
          <Stack spacing={2}>
            <Alert severity={order.status == 1 ? "success" : order.status == 0 ? "info" : "warning"}>
              {order.status == 1
                ? t("soraVas.paySuccess")
                : order.status == 0
                  ? timedOut
                    ? t("soraVas.payPendingLong")
                    : t("soraVas.payChecking")
                  : t("soraVas.payNotCompleted")}
            </Alert>
            <Stack spacing={1}>
              <Typography variant={"subtitle1"}>{order.name}</Typography>
              <Typography variant={"body2"} color={"text.secondary"} sx={{ fontFamily: "monospace" }}>
                {order.trade_no}
              </Typography>
              <Stack direction={"row"} spacing={1} sx={{ alignItems: "center" }}>
                <Typography variant={"h6"}>{vasOrderAmount(cfg, order)}</Typography>
                <VasStatusChip status={order.status} />
              </Stack>
            </Stack>
            <Stack direction={"row"} spacing={1}>
              <Button variant={"contained"} onClick={() => navigate("/shop?tab=orders")}>
                {t("soraVas.viewOrders")}
              </Button>
              <Button onClick={() => navigate("/home")}>{t("soraVas.backHome")}</Button>
            </Stack>
          </Stack>
        )}
      </Container>
    </PageContainer>
  );
};

export default ShopResult;
