// 空盒 Sora: 兑换码 management (generate / list / delete).
import {
  Box,
  DialogContent,
  IconButton,
  ListItemText,
  Stack,
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminVasCodes, adminVasDeleteCodes, adminVasGenCodes, VasRedeemCode } from "../../../../api/sora_e.ts";
import { useAppDispatch } from "../../../../redux/hooks.ts";
import { confirmOperation } from "../../../../redux/thunks/dialog.ts";
import { copyToClipboard } from "../../../../util";
import { formatLocalTime } from "../../../../util/datetime.ts";
import {
  DenseFilledTextField,
  DenseSelect,
  NoWrapCell,
  SecondaryButton,
  SquareChip,
  StyledTableContainerPaper,
} from "../../../Common/StyledComponents.tsx";
import DraggableDialog from "../../../Dialogs/DraggableDialog.tsx";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu.tsx";
import Add from "../../../Icons/Add.tsx";
import Delete from "../../../Icons/Delete.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import TablePagination from "../../Common/TablePagination.tsx";
import { NoMarginHelperText } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";
import { parseProducts } from "./VasProducts.tsx";

const GiftCodes = () => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const { values } = useContext(SettingContext);
  const products = useMemo(() => parseProducts(values.sora_vas_products), [values.sora_vas_products]);
  const pointsName = values.sora_vas_points_name || t("soraVas.pointsDefault");
  const [codes, setCodes] = useState<VasRedeemCode[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [generated, setGenerated] = useState<VasRedeemCode[] | undefined>();
  const [form, setForm] = useState({ target: "points", qty: 100, count: 10, max_uses: 1, expires_days: 0, note: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    dispatch(adminVasCodes("", -1, page, pageSize))
      .then((r) => {
        setCodes(r.codes);
        setTotal(r.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dispatch, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const generate = () => {
    const p = products.find((x) => x.id == form.target);
    setBusy(true);
    dispatch(
      adminVasGenCodes({
        kind: form.target == "points" ? "points" : p?.type ?? "",
        product_id: form.target == "points" ? "" : form.target,
        qty: form.qty,
        count: form.count,
        max_uses: form.max_uses,
        expires_days: form.expires_days,
        note: form.note,
      }),
    )
      .then((r) => {
        setOpen(false);
        setGenerated(r.codes);
        load();
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  };

  const del = (c: VasRedeemCode) =>
    dispatch(confirmOperation(t("soraVas.confirmDeleteCode", { code: c.code })))
      .then(() => dispatch(adminVasDeleteCodes([c.id])))
      .then(load)
      .catch(() => {});

  const num = (k: "qty" | "count" | "max_uses" | "expires_days", label: string, des: string, min = 1) => (
    <SettingForm title={label} lgWidth={12}>
      <DenseFilledTextField
        fullWidth
        type={"number"}
        value={form[k]}
        slotProps={{ htmlInput: { min } }}
        onChange={(e) => setForm({ ...form, [k]: parseInt(e.target.value) || 0 })}
      />
      <NoMarginHelperText>{des}</NoMarginHelperText>
    </SettingForm>
  );

  const contentLabel = (c: VasRedeemCode) =>
    c.kind == "points" ? `${c.qty} ${pointsName}` : `${c.name}${c.qty > 1 ? ` × ${c.qty}` : ""}`;

  return (
    <Box>
      <DraggableDialog
        title={t("vas.generateGiftCode")}
        showActions
        showCancel
        loading={busy}
        onAccept={generate}
        dialogProps={{ open, onClose: () => setOpen(false), fullWidth: true, maxWidth: "sm" }}
      >
        <DialogContent>
          <Stack spacing={2}>
            <SettingForm title={t("vas.linkedProduct")} lgWidth={12}>
              <DenseSelect
                fullWidth
                value={form.target}
                onChange={(e) => setForm({ ...form, target: e.target.value as string })}
              >
                <SquareMenuItem value={"points"}>
                  <ListItemText slotProps={{ primary: { variant: "body2" } }}>{pointsName}</ListItemText>
                </SquareMenuItem>
                {products.map((p) => (
                  <SquareMenuItem value={p.id} key={p.id}>
                    <ListItemText slotProps={{ primary: { variant: "body2" } }}>
                      {p.name} ({t(p.type == "storage" ? "vas.storagePack" : "vas.purchasableGroups")})
                    </ListItemText>
                  </SquareMenuItem>
                ))}
              </DenseSelect>
            </SettingForm>
            {num("qty", t("vas.productQyt"), t("vas.productQytDes"))}
            {num("count", t("vas.numberOfCodes"), t("vas.numberOfCodesDes"))}
            {num("max_uses", t("soraVas.maxUses"), t("soraVas.maxUsesDes"))}
            {num("expires_days", t("soraVas.codeExpires"), t("soraVas.codeExpiresDes"), 0)}
            <SettingForm title={t("soraVas.note")} lgWidth={12}>
              <DenseFilledTextField
                fullWidth
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </SettingForm>
          </Stack>
        </DialogContent>
      </DraggableDialog>
      <DraggableDialog
        title={t("vas.generatingResult")}
        showActions
        hideOk
        showCancel
        secondaryAction={
          <SecondaryButton
            variant={"contained"}
            onClick={() => {
              copyToClipboard((generated ?? []).map((c) => c.code).join("\n"));
              setGenerated(undefined);
            }}
          >
            {t("giftCodes.copyAndClose")}
          </SecondaryButton>
        }
        dialogProps={{ open: !!generated, onClose: () => setGenerated(undefined), fullWidth: true, maxWidth: "xs" }}
      >
        <DialogContent>
          <Typography variant={"body2"} color={"text.secondary"} sx={{ mb: 1 }}>
            {t("soraVas.generatedDes")}
          </Typography>
          <DenseFilledTextField
            fullWidth
            multiline
            value={(generated ?? []).map((c) => c.code).join("\n")}
            slotProps={{ htmlInput: { readOnly: true } }}
          />
        </DialogContent>
      </DraggableDialog>
      <Box sx={{ mb: 1 }}>
        <SecondaryButton variant="contained" startIcon={<Add />} onClick={() => setOpen(true)}>
          {t("vas.generateGiftCode")}
        </SecondaryButton>
      </Box>
      <TableContainer component={StyledTableContainerPaper}>
        <Table size="small" sx={{ width: "100%" }}>
          <TableHead>
            <TableRow>
              <NoWrapCell>{t("vas.code")}</NoWrapCell>
              <NoWrapCell>{t("vas.productName")}</NoWrapCell>
              <NoWrapCell>{t("soraVas.uses")}</NoWrapCell>
              <NoWrapCell>{t("vas.status")}</NoWrapCell>
              <NoWrapCell>{t("soraVas.codeExpires")}</NoWrapCell>
              <NoWrapCell>{t("soraVas.note")}</NoWrapCell>
              <NoWrapCell align={"right"}>{t("vas.actions")}</NoWrapCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!loading && codes.length == 0 && (
              <TableRow>
                <NoWrapCell colSpan={7} align="center">
                  <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant="caption" color="text.secondary">
                    {t("application:setting.listEmpty")}
                  </Typography>
                </NoWrapCell>
              </TableRow>
            )}
            {codes.map((c) => {
              const usedUp = c.used >= c.max_uses;
              const expired = c.expires_at > 0 && c.expires_at * 1000 < Date.now();
              return (
                <TableRow key={c.id} hover>
                  <NoWrapCell sx={{ fontFamily: "monospace" }}>{c.code}</NoWrapCell>
                  <NoWrapCell>{contentLabel(c)}</NoWrapCell>
                  <NoWrapCell>
                    {c.used} / {c.max_uses}
                  </NoWrapCell>
                  <NoWrapCell>
                    <SquareChip
                      size={"small"}
                      variant={"outlined"}
                      color={usedUp || expired ? "default" : "success"}
                      label={usedUp ? t("vas.used") : expired ? t("soraVas.expired") : t("vas.notUsed")}
                    />
                  </NoWrapCell>
                  <NoWrapCell>{c.expires_at > 0 ? formatLocalTime(dayjs.unix(c.expires_at)) : "-"}</NoWrapCell>
                  <NoWrapCell>{c.note || "-"}</NoWrapCell>
                  <NoWrapCell align={"right"}>
                    <IconButton size={"small"} onClick={() => del(c)} aria-label={"delete"}>
                      <Delete fontSize={"small"} />
                    </IconButton>
                  </NoWrapCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {total > 0 && (
        <Box sx={{ mt: 1 }}>
          <TablePagination
            page={page}
            totalItems={total}
            rowsPerPage={pageSize}
            rowsPerPageOptions={[10, 25, 50]}
            onRowsPerPageChange={(v) => {
              setPageSize(v);
              setPage(1);
            }}
            onChange={(_, v) => setPage(v)}
          />
        </Box>
      )}
    </Box>
  );
};

export default GiftCodes;
