// 空盒 Sora: third-party sign-in buttons on the login page.
import { GitHub, VpnKeyOutlined } from "@mui/icons-material";
import { LoadingButton } from "@mui/lab";
import { Alert, Box, Divider, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import { enqueueSnackbar } from "notistack";
import {
  bindSoraSSOTicket,
  getSoraSSOProviders,
  SORA_SSO_TICKET_KEY,
  SoraSSOProvider,
  startSoraSSO,
} from "../../../../api/sora_d.ts";
import { LoginResponse } from "../../../../api/user.ts";
import { AppThunk } from "../../../../redux/store.ts";
import { refreshUserSession, setTargetSession } from "../../../../redux/thunks/session.ts";
import { DefaultCloseAction } from "../../../Common/Snackbar/snackbar.tsx";
import { useAppDispatch } from "../../../../redux/hooks.ts";
import { useQuery } from "../../../../util";

export const SoraSSOIcon = ({ provider, size = 20 }: { provider: SoraSSOProvider; size?: number }) => {
  if (provider.id == "github") {
    return <GitHub sx={{ fontSize: size }} />;
  }
  if (provider.id == "qq") {
    return (
      <Box
        component={"span"}
        sx={{
          width: size,
          height: size,
          borderRadius: "50%",
          bgcolor: "#12B7F5",
          color: "#fff",
          fontSize: size * 0.45,
          fontWeight: 700,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1,
        }}
      >
        QQ
      </Box>
    );
  }
  if (provider.icon && /^(https?:\/\/|\/|data:image\/)/.test(provider.icon)) {
    return (
      <Box component={"img"} src={provider.icon} alt={""} sx={{ width: size, height: size, objectFit: "contain" }} />
    );
  }
  return <VpnKeyOutlined sx={{ fontSize: size }} />;
};

export const soraSSOName = (p: SoraSSOProvider, t: (k: string) => string) =>
  p.id == "qq" ? "QQ" : p.id == "github" ? "GitHub" : t(p.name || "SSO");

const SoraSSOButtons = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const query = useQuery();
  const [providers, setProviders] = useState<SoraSSOProvider[]>([]);
  const [loading, setLoading] = useState("");

  useEffect(() => {
    dispatch(getSoraSSOProviders())
      .then((r) => setProviders(r.providers ?? []))
      .catch(() => setProviders([]));
  }, []);

  if (providers.length == 0) {
    return null;
  }

  const go = (p: SoraSSOProvider) => {
    setLoading(p.id);
    dispatch(startSoraSSO(p.id, "login", query.get("redirect") ?? ""))
      .then((r) => {
        window.location.assign(r.url);
      })
      .catch(() => setLoading(""));
  };

  return (
    <Box sx={{ mt: 3 }}>
      <Divider>
        <Typography variant={"caption"} color={"text.secondary"}>
          {t("sora.sso.orSignInWith")}
        </Typography>
      </Divider>
      <Stack spacing={1} sx={{ mt: 2 }}>
        {providers.map((p) => (
          <LoadingButton
            key={p.id}
            variant={"outlined"}
            fullWidth
            loading={loading == p.id}
            disabled={loading != "" && loading != p.id}
            startIcon={<SoraSSOIcon provider={p} />}
            onClick={() => go(p)}
          >
            <span>{t("sora.sso.signInWith", { name: soraSSOName(p, t) })}</span>
          </LoadingButton>
        ))}
      </Stack>
    </Box>
  );
};

export default SoraSSOButtons;

// soraFinishLogin completes a password / 2FA login and, when the user came from an
// unbound third-party sign-in, binds that identity to the account first.
export function soraFinishLogin(loginRes: LoginResponse, redirect: string | null): AppThunk<Promise<void>> {
  return async (dispatch) => {
    const raw = sessionStorage.getItem(SORA_SSO_TICKET_KEY);
    if (raw) {
      sessionStorage.removeItem(SORA_SSO_TICKET_KEY);
      try {
        const { ticket } = JSON.parse(raw);
        dispatch(setTargetSession(loginRes));
        await dispatch(bindSoraSSOTicket(ticket));
        enqueueSnackbar({
          message: i18next.t("application:sora.sso.bindSuccess"),
          variant: "success",
          action: DefaultCloseAction,
        });
        dispatch(refreshUserSession(loginRes, "/settings?tab=sso"));
        return;
      } catch (e) {
        console.warn("sso bind failed", e);
      }
    }
    dispatch(refreshUserSession(loginRes, redirect));
  };
}

export const SoraPendingBindAlert = () => {
  const { t } = useTranslation();
  const raw = sessionStorage.getItem(SORA_SSO_TICKET_KEY);
  if (!raw) return null;
  let info: { provider?: string; name?: string } = {};
  try {
    info = JSON.parse(raw);
  } catch (e) {
    return null;
  }
  const name = info.provider == "qq" ? "QQ" : info.provider == "github" ? "GitHub" : t("sora.sso.oidcShort");
  return (
    <Alert
      severity={"info"}
      sx={{ mb: 2 }}
      onClose={() => {
        sessionStorage.removeItem(SORA_SSO_TICKET_KEY);
        window.location.reload();
      }}
    >
      {t("sora.sso.pendingBind", { name, account: info.name || name })}
    </Alert>
  );
};
