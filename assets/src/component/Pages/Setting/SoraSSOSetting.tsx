// 空盒 Sora: 设置 → 账号绑定 (third-party sign-in bindings).
import { LoadingButton } from "@mui/lab";
import { Alert, Box, List, ListItem, ListItemAvatar, ListItemText, Stack, styled, Typography } from "@mui/material";
import dayjs from "dayjs";
import { enqueueSnackbar } from "notistack";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getSoraSSOBindings,
  setSoraSSOPassword,
  SoraSSOBindingsResponse,
  startSoraSSO,
  unbindSoraSSO,
} from "../../../api/sora_d.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { confirmOperation } from "../../../redux/thunks/dialog.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import { DefaultCloseAction } from "../../Common/Snackbar/snackbar.tsx";
import { DenseFilledTextField } from "../../Common/StyledComponents.tsx";
import { SoraSSOIcon, soraSSOName } from "../Login/Signin/SoraSSOButtons.tsx";
import SettingForm from "./SettingForm.tsx";
import { soraUseSSOAvatar } from "../../../api/sora_f.ts";

const BindingItem = styled(ListItem)(({ theme }) => ({
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${theme.palette.divider}`,
  marginTop: theme.spacing(1),
  gap: theme.spacing(1),
  flexWrap: "wrap",
}));

const SoraSSOSetting = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [data, setData] = useState<SoraSSOBindingsResponse | undefined>();
  const [busy, setBusy] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");

  const load = () =>
    dispatch(getSoraSSOBindings())
      .then(setData)
      .catch(() => {});
  // 空盒 Sora batch F: use the third-party avatar as site avatar
  const applyAvatar = (provider: string) => {
    setBusy("avatar-" + provider);
    dispatch(soraUseSSOAvatar(provider))
      .then(() => {
        enqueueSnackbar({ message: t("soraF.avatarUpdated"), variant: "success", action: DefaultCloseAction });
        setTimeout(() => window.location.reload(), 800);
      })
      .catch(() => {})
      .finally(() => setBusy(""));
  };
  useEffect(() => {
    load();
  }, []);

  if (!data) {
    return (
      <Box sx={{ pt: 10, display: "flex", justifyContent: "center" }}>
        <FacebookCircularProgress />
      </Box>
    );
  }

  const bind = (provider: string) => {
    setBusy(provider);
    dispatch(startSoraSSO(provider, "bind", "/settings?tab=sso"))
      .then((r) => window.location.assign(r.url))
      .catch(() => setBusy(""));
  };

  const unbind = (provider: string, name: string) => {
    dispatch(confirmOperation(t("sora.sso.unbindConfirm", { name })))
      .then(() => {
        setBusy(provider);
        dispatch(unbindSoraSSO(provider))
          .then(() => {
            enqueueSnackbar({ message: t("sora.sso.unbindSuccess"), variant: "success", action: DefaultCloseAction });
            return load();
          })
          .finally(() => setBusy(""));
      })
      .catch(() => {});
  };

  const savePassword = () => {
    if (pwd.length < 6) {
      enqueueSnackbar({ message: t("sora.sso.passwordTooShort"), variant: "warning", action: DefaultCloseAction });
      return;
    }
    if (pwd !== pwd2) {
      enqueueSnackbar({ message: t("login.passwordNotMatch"), variant: "warning", action: DefaultCloseAction });
      return;
    }
    setBusy("pwd");
    dispatch(setSoraSSOPassword(pwd))
      .then(() => {
        enqueueSnackbar({ message: t("sora.sso.passwordSet"), variant: "success", action: DefaultCloseAction });
        setPwd("");
        setPwd2("");
        return load();
      })
      .finally(() => setBusy(""));
  };

  // providers enabled on the site, plus any bound provider that is now disabled
  const ids = [...data.providers.map((p) => p.id)];
  data.bindings.forEach((b) => !ids.includes(b.provider) && ids.push(b.provider));

  return (
    <Stack spacing={3}>
      <SettingForm title={t("sora.sso.linkedAccounts")} lgWidth={6}>
        <Typography variant={"body2"} color={"text.secondary"}>
          {t("sora.sso.linkedAccountsDes")}
        </Typography>
        {ids.length == 0 && (
          <Alert severity={"info"} sx={{ mt: 1 }}>
            {t("sora.sso.noProviders")}
          </Alert>
        )}
        <List disablePadding>
          {ids.map((id) => {
            const p = data.providers.find((x) => x.id == id) ?? { id, name: id == "oidc" ? "SSO" : id };
            const enabled = data.providers.some((x) => x.id == id);
            const b = data.bindings.find((x) => x.provider == id);
            const name = soraSSOName(p, t);
            return (
              <BindingItem key={id}>
                <ListItemAvatar sx={{ minWidth: 36 }}>
                  <SoraSSOIcon provider={p} size={24} />
                </ListItemAvatar>
                <ListItemText
                  sx={{ flex: "1 1 160px" }}
                  primary={name}
                  secondary={
                    b
                      ? t("sora.sso.boundAs", {
                          account: b.name || b.email || name,
                          time: dayjs(b.created_at).format("YYYY-MM-DD HH:mm"),
                        })
                      : enabled
                        ? t("sora.sso.notBound")
                        : t("sora.sso.providerDisabled")
                  }
                />
                {b && b.avatar && (
                  <LoadingButton
                    variant={"text"}
                    size={"small"}
                    loading={busy == "avatar-" + id}
                    onClick={() => applyAvatar(id)}
                  >
                    <span>{t("soraF.useAvatar")}</span>
                  </LoadingButton>
                )}
                {b ? (
                  <LoadingButton
                    variant={"outlined"}
                    color={"error"}
                    size={"small"}
                    loading={busy == id}
                    onClick={() => unbind(id, name)}
                  >
                    <span>{t("sora.sso.unbind")}</span>
                  </LoadingButton>
                ) : (
                  enabled && (
                    <LoadingButton variant={"contained"} size={"small"} loading={busy == id} onClick={() => bind(id)}>
                      <span>{t("sora.sso.bind")}</span>
                    </LoadingButton>
                  )
                )}
              </BindingItem>
            );
          })}
        </List>
      </SettingForm>
      {!data.has_password && (
        <SettingForm title={t("sora.sso.setPassword")} lgWidth={6}>
          <Typography variant={"body2"} color={"text.secondary"}>
            {t("sora.sso.setPasswordDes")}
          </Typography>
          <Stack spacing={2} sx={{ mt: 2 }}>
            <DenseFilledTextField
              label={t("login.newPassword")}
              fullWidth
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              inputProps={{ type: "password", minLength: 6, maxLength: 128, autoComplete: "new-password" }}
            />
            <DenseFilledTextField
              label={t("login.repeatPassword")}
              fullWidth
              value={pwd2}
              onChange={(e) => setPwd2(e.target.value)}
              inputProps={{ type: "password", minLength: 6, maxLength: 128, autoComplete: "new-password" }}
            />
            <Box>
              <LoadingButton variant={"contained"} loading={busy == "pwd"} onClick={savePassword}>
                <span>{t("fileManager.save")}</span>
              </LoadingButton>
            </Box>
          </Stack>
        </SettingForm>
      )}
    </Stack>
  );
};

export default SoraSSOSetting;
