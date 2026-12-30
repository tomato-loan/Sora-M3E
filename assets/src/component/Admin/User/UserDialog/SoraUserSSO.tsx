// 空盒 Sora batch F: admin user dialog — bound third-party accounts (QQ / GitHub / OIDC)
// and over-quota freeze state (封禁缓冲期).
import { Box, Typography } from "@mui/material";
import dayjs from "dayjs";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminSoraUserSSO, adminSoraUserSSOUnbind, SoraAdminUserSSO } from "../../../../api/sora_f.ts";
import { useAppDispatch } from "../../../../redux/hooks.ts";
import { confirmOperation } from "../../../../redux/thunks/dialog.ts";
import { SquareChip } from "../../../Common/StyledComponents.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";

const providerName = (p: string) => (p == "qq" ? "QQ" : p == "github" ? "GitHub" : p == "oidc" ? "OIDC" : p);

const SoraUserSSO = ({ uid }: { uid?: number }) => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const [data, setData] = useState<SoraAdminUserSSO | undefined>();

  const load = useCallback(() => {
    if (!uid) return;
    dispatch(adminSoraUserSSO(uid))
      .then(setData)
      .catch(() => {});
  }, [uid]);
  useEffect(() => load(), [load]);

  const unbind = (provider: string) => {
    if (!uid) return;
    dispatch(confirmOperation(t("soraF.adminUnbindConfirm", { name: providerName(provider) }))).then(() =>
      dispatch(adminSoraUserSSOUnbind(uid, provider))
        .then(load)
        .catch(() => {}),
    );
  };

  if (!uid || !data) return null;
  return (
    <>
      <SettingForm title={t("soraF.linkedAccounts")} noContainer lgWidth={6}>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, minHeight: 32, alignItems: "center" }}>
          {data.bindings.length == 0 && (
            <Typography variant="body2" color="text.secondary">
              {t("soraF.noLinkedAccounts")}
            </Typography>
          )}
          {data.bindings.map((b) => (
            <SquareChip
              key={b.provider}
              size="small"
              label={`${providerName(b.provider)}${b.name ? "：" + b.name : ""}`}
              title={dayjs(b.created_at).format("YYYY-MM-DD HH:mm")}
              onDelete={() => unbind(b.provider)}
            />
          ))}
          {!data.has_password && data.bindings.length > 0 && (
            <Typography variant="caption" color="text.secondary">
              {t("soraF.ssoOnly")}
            </Typography>
          )}
        </Box>
      </SettingForm>
      {data.over_quota_since > 0 && (
        <SettingForm title={t("soraF.overQuota")} noContainer lgWidth={6}>
          <Typography variant="body2" color={data.frozen_at > 0 ? "error" : "warning.main"}>
            {data.frozen_at > 0
              ? t("soraF.frozenAt", { time: dayjs.unix(data.frozen_at).format("YYYY-MM-DD HH:mm") })
              : t("soraF.overQuotaSince", { time: dayjs.unix(data.over_quota_since).format("YYYY-MM-DD HH:mm") })}
          </Typography>
        </SettingForm>
      )}
    </>
  );
};

export default SoraUserSSO;
