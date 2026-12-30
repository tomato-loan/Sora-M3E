// 空盒 Sora: 增值服务 product editor (容量包 / 可购用户组), stored in setting sora_vas_products.
import {
  Box,
  DialogContent,
  FormControl,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatVasMoney, VasProduct } from "../../../../api/sora_e.ts";
import { sizeToString } from "../../../../util";
import {
  DenseFilledTextField,
  NoWrapCell,
  SecondaryButton,
  StyledTableContainerPaper,
} from "../../../Common/StyledComponents.tsx";
import SizeInput from "../../../Common/SizeInput.tsx";
import DraggableDialog from "../../../Dialogs/DraggableDialog.tsx";
import Add from "../../../Icons/Add.tsx";
import Delete from "../../../Icons/Delete.tsx";
import Edit from "../../../Icons/Edit.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import GroupSelectionInput from "../../Common/GroupSelectionInput.tsx";
import { NoMarginHelperText } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const parseProducts = (v?: string): VasProduct[] => {
  try {
    const r = JSON.parse(v || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

const toUnits = (v: string, unit: number) => {
  const n = parseFloat(v);
  if (isNaN(n) || n < 0) return 0;
  return Math.round(n * unit);
};

const ProductDialog = ({
  open,
  onClose,
  type,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  type: "storage" | "group";
  initial?: VasProduct;
  onSave: (p: VasProduct) => void;
}) => {
  const { t } = useTranslation("dashboard");
  const { values } = useContext(SettingContext);
  const unit = parseInt(values.sora_vas_currency_unit ?? "100") || 100;
  const symbol = values.sora_vas_currency_symbol ?? "¥";
  const pointsName = values.sora_vas_points_name || t("soraVas.pointsDefault");
  const [p, setP] = useState<VasProduct>(
    initial ?? {
      id: newId(),
      type,
      name: "",
      price: 0,
      points: 0,
      days: 30,
      size: type == "storage" ? 10 * 1024 ** 3 : undefined,
    },
  );
  const [price, setPrice] = useState(formatVasMoney(initial?.price ?? 0, unit));
  const [err, setErr] = useState("");

  const save = () => {
    const out = {
      ...p,
      name: p.name.trim(),
      price: toUnits(price, unit),
      des: (p.des ?? []).map((d) => d.trim()).filter(Boolean),
    };
    if (!out.name) return setErr(t("soraVas.errName"));
    if (!out.days || out.days < 1) return setErr(t("soraVas.errDays"));
    if (type == "storage" && (!out.size || out.size <= 0)) return setErr(t("soraVas.errSize"));
    if (type == "group" && !out.group_id) return setErr(t("soraVas.errGroup"));
    if (out.price <= 0 && !(out.points && out.points > 0)) return setErr(t("soraVas.errPrice"));
    onSave(out);
  };

  return (
    <DraggableDialog
      title={
        initial
          ? t(type == "storage" ? "vas.editStoragePack" : "vas.editMembership")
          : t(type == "storage" ? "vas.addStoragePack" : "vas.addMembership")
      }
      showActions
      showCancel
      onAccept={save}
      dialogProps={{ open, onClose, fullWidth: true, maxWidth: "sm" }}
    >
      <DialogContent>
        <Stack spacing={2}>
          <SettingForm title={t("vas.productName")} lgWidth={12}>
            <DenseFilledTextField fullWidth value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
            <NoMarginHelperText>{t("vas.productNameDes")}</NoMarginHelperText>
          </SettingForm>
          {type == "storage" ? (
            <SettingForm title={t("vas.size")} lgWidth={12}>
              <SizeInput value={p.size ?? 0} onChange={(v) => setP({ ...p, size: v })} />
              <NoMarginHelperText>{t("vas.packSizeDes")}</NoMarginHelperText>
            </SettingForm>
          ) : (
            <SettingForm title={t("vas.group")} lgWidth={12}>
              <GroupSelectionInput
                fullWidth
                value={p.group_id ? `${p.group_id}` : ""}
                onChange={(v) => setP({ ...p, group_id: parseInt(v) || undefined })}
              />
              <NoMarginHelperText>{t("soraVas.groupDes")}</NoMarginHelperText>
            </SettingForm>
          )}
          <SettingForm title={t("vas.durationDay")} lgWidth={12}>
            <DenseFilledTextField
              fullWidth
              type={"number"}
              value={p.days}
              slotProps={{ htmlInput: { min: 1 } }}
              onChange={(e) => setP({ ...p, days: parseInt(e.target.value) || 0 })}
            />
            <NoMarginHelperText>
              {t(type == "storage" ? "vas.durationDayDes" : "vas.durationGroupDes")}
            </NoMarginHelperText>
          </SettingForm>
          <SettingForm title={t("soraVas.priceMoney", { symbol })} lgWidth={12}>
            <DenseFilledTextField
              fullWidth
              type={"number"}
              value={price}
              slotProps={{
                htmlInput: { min: 0, step: 1 / unit },
                input: { startAdornment: <InputAdornment position="start">{symbol}</InputAdornment> },
              }}
              onChange={(e) => setPrice(e.target.value)}
            />
            <NoMarginHelperText>{t("soraVas.priceMoneyDes")}</NoMarginHelperText>
          </SettingForm>
          <SettingForm title={t("soraVas.pricePoints", { name: pointsName })} lgWidth={12}>
            <DenseFilledTextField
              fullWidth
              type={"number"}
              value={p.points ?? 0}
              slotProps={{ htmlInput: { min: 0 } }}
              onChange={(e) => setP({ ...p, points: parseInt(e.target.value) || 0 })}
            />
            <NoMarginHelperText>{t("vas.priceCreditsDes")}</NoMarginHelperText>
          </SettingForm>
          <SettingForm title={t("vas.productDescription")} lgWidth={12}>
            <DenseFilledTextField
              fullWidth
              multiline
              minRows={2}
              value={(p.des ?? []).join("\n")}
              onChange={(e) => setP({ ...p, des: e.target.value.split("\n") })}
            />
            <NoMarginHelperText>{t("vas.productDescriptionDes")}</NoMarginHelperText>
          </SettingForm>
          <SettingForm title={t("soraVas.chip")} lgWidth={12}>
            <DenseFilledTextField
              fullWidth
              value={p.chip ?? ""}
              onChange={(e) => setP({ ...p, chip: e.target.value })}
            />
            <NoMarginHelperText>{t("soraVas.chipDes")}</NoMarginHelperText>
          </SettingForm>
          <FormControl>
            <FormControlLabel
              control={<Switch checked={!!p.highlight} onChange={(e) => setP({ ...p, highlight: e.target.checked })} />}
              label={t("vas.highlight")}
            />
            <NoMarginHelperText>{t("vas.highlightDes")}</NoMarginHelperText>
          </FormControl>
          <FormControl>
            <FormControlLabel
              control={<Switch checked={!p.disabled} onChange={(e) => setP({ ...p, disabled: !e.target.checked })} />}
              label={t("soraVas.onSale")}
            />
          </FormControl>
          {err && (
            <Typography variant={"body2"} color={"error"}>
              {err}
            </Typography>
          )}
        </Stack>
      </DialogContent>
    </DraggableDialog>
  );
};

export const VasProductsEditor = ({ type }: { type: "storage" | "group" }) => {
  const { t } = useTranslation("dashboard");
  const { values, setSettings } = useContext(SettingContext);
  const all = useMemo(() => parseProducts(values.sora_vas_products), [values.sora_vas_products]);
  const list = all.filter((p) => p.type == type);
  const unit = parseInt(values.sora_vas_currency_unit ?? "100") || 100;
  const symbol = values.sora_vas_currency_symbol ?? "¥";
  const pointsName = values.sora_vas_points_name || t("soraVas.pointsDefault");
  const [editing, setEditing] = useState<VasProduct | undefined>();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);

  const commit = (next: VasProduct[]) => setSettings({ sora_vas_products: JSON.stringify(next) });
  const onSave = (p: VasProduct) => {
    const idx = all.findIndex((x) => x.id == p.id);
    const next = [...all];
    if (idx >= 0) next[idx] = p;
    else next.push(p);
    commit(next);
    setOpen(false);
  };
  const openDialog = (p?: VasProduct) => {
    setEditing(p);
    setKey((k) => k + 1);
    setOpen(true);
  };

  return (
    <Box>
      {open && (
        <ProductDialog
          key={key}
          open={open}
          onClose={() => setOpen(false)}
          type={type}
          initial={editing}
          onSave={onSave}
        />
      )}
      <Box sx={{ mb: 1 }}>
        <SecondaryButton variant="contained" startIcon={<Add />} onClick={() => openDialog()}>
          {t(type == "storage" ? "vas.addStoragePack" : "vas.addMembership")}
        </SecondaryButton>
      </Box>
      <TableContainer component={StyledTableContainerPaper}>
        <Table sx={{ width: "100%" }} size="small">
          <TableHead>
            <TableRow>
              <NoWrapCell>{t("vas.name")}</NoWrapCell>
              <NoWrapCell>{t("vas.price")}</NoWrapCell>
              <NoWrapCell>{t("vas.duration")}</NoWrapCell>
              <NoWrapCell>{type == "storage" ? t("vas.size") : t("vas.group")}</NoWrapCell>
              <NoWrapCell>{t("soraVas.onSale")}</NoWrapCell>
              <NoWrapCell align={"right"}>{t("vas.actions")}</NoWrapCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {list.length == 0 && (
              <TableRow>
                <NoWrapCell colSpan={6} align="center">
                  <Typography component={"div"} sx={{ position: "sticky", left: 16, width: "min(100%, calc(100vw - 64px))", textAlign: "center" }} variant="caption" color="text.secondary">
                    {t("application:setting.listEmpty")}
                  </Typography>
                </NoWrapCell>
              </TableRow>
            )}
            {list.map((p) => (
              <TableRow key={p.id} hover>
                <NoWrapCell>{p.name}</NoWrapCell>
                <NoWrapCell>
                  {p.price > 0 ? `${symbol}${formatVasMoney(p.price, unit)}` : "-"}
                  {p.points ? ` / ${p.points} ${pointsName}` : ""}
                </NoWrapCell>
                <NoWrapCell>{t("application:vas.validDurationDays", { num: p.days })}</NoWrapCell>
                <NoWrapCell>{type == "storage" ? sizeToString(p.size ?? 0) : `#${p.group_id}`}</NoWrapCell>
                <NoWrapCell>{p.disabled ? t("vas.no") : t("vas.yes")}</NoWrapCell>
                <NoWrapCell align={"right"}>
                  <IconButton size={"small"} onClick={() => openDialog(p)} aria-label={"edit"}>
                    <Edit fontSize={"small"} />
                  </IconButton>
                  <IconButton
                    size={"small"}
                    onClick={() => commit(all.filter((x) => x.id != p.id))}
                    aria-label={"delete"}
                  >
                    <Delete fontSize={"small"} />
                  </IconButton>
                </NoWrapCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};
