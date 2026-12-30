// 空盒 Sora: admin user dialog — 积分 balance/adjust, storage packs, purchased group (增值服务).
import { Box, DialogContent, IconButton, Link, Stack, Tooltip, Typography } from "@mui/material";
import dayjs from "dayjs";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  adminVasAdjustPoints,
  adminVasDeletePack,
  adminVasEndSub,
  adminVasUser,
  VasMe,
} from "../../../../api/sora_e.ts";
import { useAppDispatch } from "../../../../redux/hooks.ts";
import { confirmOperation } from "../../../../redux/thunks/dialog.ts";
import { sizeToString } from "../../../../util";
import { formatLocalTime } from "../../../../util/datetime.ts";
import { DenseFilledTextField } from "../../../Common/StyledComponents.tsx";
import DraggableDialog from "../../../Dialogs/DraggableDialog.tsx";
import Delete from "../../../Icons/Delete.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import { NoMarginHelperText } from "../../Settings/Settings.tsx";

const SoraUserVas = ({ uid, onGroupChanged }: { uid?: number; onGroupChanged?: () => void }) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [data, setData] = useState<VasMe | undefined>();
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!uid) return;
    dispatch(adminVasUser(uid))
      .then(setData)
      .catch(() => {});
  }, [uid]);
  useEffect(() => load(), [load]);

  const adjust = () => {
    const d = parseInt(delta);
    if (!uid || !d) return;
    setBusy(true);
    dispatch(adminVasAdjustPoints(uid, d, reason))
      .then(() => {
        setOpen(false);
        setDelta("");
        setReason("");
        load();
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  };

  const sub = data?.subscription;
  return (
    <>
      <DraggableDialog
        title={t("soraVas.adjustPoints")}
        showActions
        showCancel
        loading={busy}
        onAccept={adjust}
        dialogProps={{ open, onClose: () => setOpen(false), fullWidth: true, maxWidth: "xs" }}
      >
        <DialogContent>
          <Stack spacing={2}>
            <DenseFilledTextField
              label={t("soraVas.pointsDelta")}
              type={"number"}
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              helperText={t("soraVas.pointsDeltaDes")}
            />
            <DenseFilledTextField
              label={t("soraVas.note")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Stack>
        </DialogContent>
      </DraggableDialog>
      <SettingForm title={t("application:vas.points")} noContainer lgWidth={6}>
        <DenseFilledTextField fullWidth value={data?.points ?? 0} slotProps={{ htmlInput: { readOnly: true } }} />
        <NoMarginHelperText>
          <Link
            href={"#/"}
            underline={"hover"}
            onClick={(e) => {
              e.preventDefault();
              setOpen(true);
            }}
          >
            {t("soraVas.adjustPoints")}
          </Link>
        </NoMarginHelperText>
      </SettingForm>
      <SettingForm title={t("user.originUserGroup")} noContainer lgWidth={6}>
        <DenseFilledTextField
          fullWidth
          value={sub ? `${sub.prev_group_name || "#" + sub.prev_group_id}` : t("user.noOriginUserGroup")}
          slotProps={{ htmlInput: { readOnly: true } }}
        />
        <NoMarginHelperText>{t("user.originUserGroupDes")}</NoMarginHelperText>
      </SettingForm>
      <SettingForm title={t("user.groupExpired")} noContainer lgWidth={6}>
        <DenseFilledTextField
          fullWidth
          value={sub ? formatLocalTime(dayjs.unix(sub.expires_at)) : "-"}
          slotProps={{ htmlInput: { readOnly: true } }}
        />
        <NoMarginHelperText>
          {t("user.groupExpiredDes")}
          {sub && (
            <>
              {" "}
              <Link
                href={"#/"}
                underline={"hover"}
                onClick={(e) => {
                  e.preventDefault();
                  dispatch(confirmOperation(t("soraVas.confirmEndSub")))
                    .then(() => dispatch(adminVasEndSub(uid!)))
                    .then(() => {
                      load();
                      onGroupChanged?.();
                    })
                    .catch(() => {});
                }}
              >
                {t("soraVas.endSub")}
              </Link>
            </>
          )}
        </NoMarginHelperText>
      </SettingForm>
      {data && data.packs.length > 0 && (
        <SettingForm title={t("soraVas.storagePacks")} noContainer lgWidth={6}>
          <Box>
            {data.packs.map((p) => (
              <Stack key={p.id} direction={"row"} spacing={1} sx={{ alignItems: "center" }}>
                <Box sx={{ flexGrow: 1 }}>
                  <Typography variant={"body2"}>
                    {p.name}，{sizeToString(p.size)}
                  </Typography>
                  <Typography variant={"caption"} color={"text.secondary"} component={"div"}>
                    {t("soraVas.expiresAt", { time: formatLocalTime(dayjs.unix(p.expires_at)) })}
                  </Typography>
                </Box>
                <Tooltip title={t("sora.delete")}>
                  <IconButton
                    size={"small"}
                    onClick={() =>
                      dispatch(confirmOperation(t("soraVas.confirmDeletePack")))
                        .then(() => dispatch(adminVasDeletePack(p.id)))
                        .then(load)
                        .catch(() => {})
                    }
                  >
                    <Delete fontSize={"small"} />
                  </IconButton>
                </Tooltip>
              </Stack>
            ))}
          </Box>
        </SettingForm>
      )}
    </>
  );
};

export default SoraUserVas;
