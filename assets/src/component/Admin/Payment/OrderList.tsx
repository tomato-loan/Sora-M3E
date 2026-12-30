// 空盒 Sora: admin 订单 (orders) page.
import {
  Box,
  Container,
  IconButton,
  ListItemText,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  adminVasDeleteOrders,
  adminVasOrderAction,
  adminVasOrders,
  getVasConfig,
  VasConfig,
  VasOrder,
  vasOrderAmount,
} from "../../../api/sora_e.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { confirmOperation } from "../../../redux/thunks/dialog.ts";
import { formatLocalTime } from "../../../util/datetime.ts";
import {
  DenseFilledTextField,
  DenseSelect,
  NoWrapTableCell,
  SecondaryButton,
  StyledTableContainerPaper,
} from "../../Common/StyledComponents.tsx";
import { SquareMenuItem } from "../../FileManager/ContextMenu/ContextMenu.tsx";
import ArrowSync from "../../Icons/ArrowSync.tsx";
import Checkmark from "../../Icons/Checkmark.tsx";
import Delete from "../../Icons/Delete.tsx";
import Dismiss from "../../Icons/Dismiss.tsx";
import PageContainer from "../../Pages/PageContainer.tsx";
import { VasStatusChip } from "../../Pages/Shop/VasStatusChip.tsx";
import PageHeader from "../../Pages/PageHeader.tsx";
import TablePagination from "../Common/TablePagination.tsx";

const OrderList = () => {
  const { t } = useTranslation("dashboard");
  const { t: ta } = useTranslation("application");
  const dispatch = useAppDispatch();
  const [cfg, setCfg] = useState<VasConfig | undefined>();
  const [orders, setOrders] = useState<VasOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [status, setStatus] = useState(-1);
  const [kind, setKind] = useState("");
  const [method, setMethod] = useState("");
  const [keyword, setKeyword] = useState("");
  const [userId, setUserId] = useState("");
  const [applied, setApplied] = useState({ keyword: "", user_id: "" });
  const [busy, setBusy] = useState<number | undefined>();

  useEffect(() => {
    dispatch(getVasConfig())
      .then(setCfg)
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    dispatch(
      adminVasOrders({ status, kind, method, keyword: applied.keyword, user_id: applied.user_id }, page, pageSize),
    )
      .then((r) => {
        setOrders(r.orders);
        setTotal(r.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dispatch, status, kind, method, applied, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const act = (o: VasOrder, action: string, confirm: string) =>
    dispatch(confirmOperation(confirm))
      .then(() => {
        setBusy(o.id);
        if (action == "delete") return dispatch(adminVasDeleteOrders([o.id]));
        return dispatch(adminVasOrderAction(o.id, action)).then(() => {});
      })
      .then(load)
      .catch(() => {})
      .finally(() => setBusy(undefined));

  const select = (value: string | number, onChange: (v: string) => void, options: [string | number, string][]) => (
    <DenseSelect
      value={value}
      onChange={(e) => {
        onChange(e.target.value as string);
        setPage(1);
      }}
      sx={{ minWidth: 120 }}
    >
      {options.map(([v, l]) => (
        <SquareMenuItem value={v} key={v}>
          <ListItemText slotProps={{ primary: { variant: "body2" } }}>{l}</ListItemText>
        </SquareMenuItem>
      ))}
    </DenseSelect>
  );

  const methodName = (m: string) =>
    ["alipay", "wxpay", "qqpay", "points", "redeem", "admin"].includes(m)
      ? ta(`soraVas.method_${m}`, { name: cfg?.points_name ?? "" })
      : m;

  return (
    <PageContainer>
      <Container maxWidth="xl">
        <PageHeader title={t("vas.orders")} />
        <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: "center", flexWrap: "wrap", gap: 1 }} useFlexGap>
          {select(status, (v) => setStatus(parseInt(v)), [
            [-1, t("soraVas.allStatus")],
            [0, ta("soraVas.status_0")],
            [1, ta("soraVas.status_1")],
            [2, ta("soraVas.status_2")],
            [3, ta("soraVas.status_3")],
          ])}
          {select(kind || "all", (v) => setKind(v == "all" ? "" : v), [
            ["all", t("soraVas.allKinds")],
            ["storage", t("vas.storagePack")],
            ["group", t("vas.purchasableGroups")],
            ["points", cfg?.points_name || t("vas.credits")],
          ])}
          {select(method || "all", (v) => setMethod(v == "all" ? "" : v), [
            ["all", t("soraVas.allMethods")],
            ...(["alipay", "wxpay", "qqpay", "points", "redeem", "admin"].map((m) => [m, methodName(m)]) as [
              string,
              string,
            ][]),
          ])}
          <DenseFilledTextField
            placeholder={t("soraVas.searchOrder")}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key == "Enter" && setApplied({ keyword, user_id: userId })}
            sx={{ minWidth: 220 }}
          />
          <DenseFilledTextField
            placeholder={t("event.userID")}
            value={userId}
            type={"number"}
            onChange={(e) => setUserId(e.target.value)}
            onKeyDown={(e) => e.key == "Enter" && setApplied({ keyword, user_id: userId })}
            sx={{ width: 110 }}
          />
          <SecondaryButton
            variant={"contained"}
            onClick={() => {
              setPage(1);
              setApplied({ keyword, user_id: userId });
            }}
          >
            {t("event.applyFilter")}
          </SecondaryButton>
          <Box sx={{ flexGrow: 1 }} />
          <SecondaryButton onClick={load} disabled={loading} variant={"contained"} startIcon={<ArrowSync />}>
            {t("node.refresh")}
          </SecondaryButton>
        </Stack>
        <TableContainer component={StyledTableContainerPaper}>
          <Table size="small" sx={{ width: "100%", tableLayout: "fixed", minWidth: 1150 }}>
            <TableHead>
              <TableRow>
                <NoWrapTableCell width={60}>{t("group.#")}</NoWrapTableCell>
                <NoWrapTableCell width={270}>{t("vas.orderNumber")}</NoWrapTableCell>
                <NoWrapTableCell>{t("vas.orderName")}</NoWrapTableCell>
                <NoWrapTableCell width={110}>{t("vas.amount")}</NoWrapTableCell>
                <NoWrapTableCell width={100}>{t("vas.paidBy")}</NoWrapTableCell>
                <NoWrapTableCell width={90}>{t("vas.status")}</NoWrapTableCell>
                <NoWrapTableCell width={160}>{t("vas.orderOwner")}</NoWrapTableCell>
                <NoWrapTableCell width={160}>{t("event.time")}</NoWrapTableCell>
                <NoWrapTableCell width={110} align={"right"}>
                  {t("vas.actions")}
                </NoWrapTableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading &&
                Array.from(Array(3)).map((_, i) => (
                  <TableRow key={`l-${i}`}>
                    {Array.from(Array(9)).map((__, j) => (
                      <TableCell key={j}>
                        <Skeleton variant={"text"} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!loading && orders.length == 0 && (
                <TableRow>
                  <TableCell colSpan={9} sx={{ py: 6, textAlign: "center", borderBottom: "none" }}>
                    <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant={"body2"} color={"text.secondary"}>
                      {t("soraVas.noOrders")}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                orders.map((o) => (
                  <TableRow key={o.id} hover>
                    <TableCell>{o.id}</TableCell>
                    <TableCell>
                      <Typography variant={"body2"} noWrap sx={{ fontFamily: "monospace" }}>
                        {o.trade_no}
                      </Typography>
                      {o.provider_trade_no && (
                        <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                          {o.provider_trade_no}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Tooltip title={o.error || ""}>
                        <Typography variant={"body2"} noWrap>
                          {o.name}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>{vasOrderAmount(cfg, o)}</TableCell>
                    <TableCell>{methodName(o.method)}</TableCell>
                    <TableCell>
                      <VasStatusChip status={o.status} />
                    </TableCell>
                    <TableCell>
                      <Typography variant={"body2"} noWrap>
                        {o.user ? o.user.nick || o.user.email : `#${o.user_id}`}
                      </Typography>
                      <Typography variant={"caption"} color={"text.secondary"} noWrap component={"div"}>
                        {o.user && o.user.nick ? o.user.email : `#${o.user_id}`}
                      </Typography>
                    </TableCell>
                    <NoWrapTableCell>
                      <Typography variant={"body2"} color={"text.secondary"}>
                        {formatLocalTime(dayjs.unix(o.paid_at || o.created_at))}
                      </Typography>
                    </NoWrapTableCell>
                    <TableCell align={"right"}>
                      {o.status != 1 && o.currency != "POINTS" && (
                        <Tooltip title={t("vas.markSuccessful")}>
                          <span>
                            <IconButton
                              size={"small"}
                              disabled={busy !== undefined}
                              onClick={() => act(o, "mark_paid", t("soraVas.confirmMarkPaid"))}
                            >
                              <Checkmark fontSize={"small"} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                      {o.status == 0 && (
                        <Tooltip title={t("soraVas.cancelOrder")}>
                          <span>
                            <IconButton
                              size={"small"}
                              disabled={busy !== undefined}
                              onClick={() => act(o, "cancel", t("soraVas.confirmCancel"))}
                            >
                              <Dismiss fontSize={"small"} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                      <Tooltip title={t("sora.delete")}>
                        <span>
                          <IconButton
                            size={"small"}
                            disabled={busy !== undefined}
                            onClick={() => act(o, "delete", t("vas.confirmDelete"))}
                          >
                            <Delete fontSize={"small"} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        {total > 0 && (
          <Box sx={{ mt: 1 }}>
            <TablePagination
              page={page}
              totalItems={total}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onRowsPerPageChange={(v) => {
                setPageSize(v);
                setPage(1);
              }}
              onChange={(_, v) => setPage(v)}
            />
          </Box>
        )}
      </Container>
    </PageContainer>
  );
};

export default OrderList;
