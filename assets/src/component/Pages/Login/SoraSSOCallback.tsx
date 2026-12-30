// 空盒 Sora: landing page for third-party sign-in callbacks (/session/sso/:provider).
import { LoadingButton } from "@mui/lab";
import { Alert, Box, Button, FormControl, styled, Typography } from "@mui/material";
import { MuiOtpInput } from "mui-one-time-password-input";
import { enqueueSnackbar } from "notistack";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { send2FALogin } from "../../../api/api.ts";
import { AppError } from "../../../api/request.ts";
import {
  SORA_SSO_TICKET_KEY,
  SoraSSOCallbackResponse,
  isSoraContinue,
  sendSoraSSOCallback,
} from "../../../api/sora_d.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { refreshUserSession } from "../../../redux/thunks/session.ts";
import PageTitle from "../../../router/PageTitle.tsx";
import { useQuery } from "../../../util";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import { DefaultCloseAction } from "../../Common/Snackbar/snackbar.tsx";

const OtpInput = styled(MuiOtpInput)`
  display: flex;
  gap: 8px;
  max-width: 650px;
  margin-inline: auto;
`;

export const soraProviderLabel = (p: string | undefined, t: (k: string) => string) =>
  p == "qq" ? "QQ" : p == "github" ? "GitHub" : t("sora.sso.oidcShort");

const SoraSSOCallback = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const query = useQuery();
  const { provider } = useParams();
  const started = useRef(false);
  const [error, setError] = useState("");
  const [unbound, setUnbound] = useState<SoraSSOCallbackResponse | undefined>();
  const [twoFA, setTwoFA] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const redirect = useRef<string | null>(null);

  useEffect(() => {
    if (started.current || !provider) return;
    started.current = true;
    dispatch(
      sendSoraSSOCallback(provider, {
        code: query.get("code") ?? "",
        state: query.get("state") ?? "",
        error: query.get("error") ?? "",
        error_description: query.get("error_description") ?? query.get("msg") ?? "",
      }),
    )
      .then((r) => {
        redirect.current = r.redirect || null;
        if (r.status == "login" && r.login) {
          dispatch(refreshUserSession(r.login, r.redirect || null));
        } else if (r.status == "bound") {
          enqueueSnackbar({ message: t("sora.sso.bindSuccess"), variant: "success", action: DefaultCloseAction });
          navigate(r.redirect || "/settings?tab=sso", { replace: true });
        } else if (r.status == "unbound") {
          setUnbound(r);
        }
      })
      .catch((e) => {
        if (isSoraContinue(e)) {
          setTwoFA((e as AppError).response.data);
        } else {
          setError(e instanceof AppError ? e.message : String(e));
        }
      });
  }, []);

  const submit2FA = (code: string) => {
    setLoading(true);
    dispatch(send2FALogin({ otp: code, session_id: twoFA }))
      .then((res) => dispatch(refreshUserSession(res, redirect.current)))
      .catch(() => setOtp(""))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (otp.length == 6) submit2FA(otp);
  }, [otp]);

  const loginToBind = () => {
    if (!unbound?.ticket) return;
    sessionStorage.setItem(
      SORA_SSO_TICKET_KEY,
      JSON.stringify({ ticket: unbound.ticket, provider: unbound.provider, name: unbound.name ?? "" }),
    );
    navigate("/session", { replace: true });
  };

  const name = soraProviderLabel(provider, t);
  return (
    <Box>
      <PageTitle title={t("login.signIn")} />
      {!error && !unbound && !twoFA && (
        <Box sx={{ py: 8, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <FacebookCircularProgress />
          <Typography color={"text.secondary"}>{t("sora.sso.processing", { name })}</Typography>
        </Box>
      )}
      {twoFA && (
        <Box component={"form"} onSubmit={(e) => (e.preventDefault(), submit2FA(otp))}>
          <Typography variant={"h6"}>{t("login.2FA")}</Typography>
          <Typography color={"text.secondary"} sx={{ mt: 1 }}>
            {t("login.input2FACode")}
          </Typography>
          <FormControl variant="standard" margin="normal" required fullWidth>
            <OtpInput TextFieldsProps={{ disabled: loading }} autoFocus length={6} value={otp} onChange={setOtp} />
          </FormControl>
          <LoadingButton sx={{ mt: 2 }} type="submit" fullWidth variant="contained" loading={loading}>
            <span>{t("login.signIn")}</span>
          </LoadingButton>
        </Box>
      )}
      {unbound && (
        <Box>
          <Typography variant={"h6"}>{t("sora.sso.notBoundTitle", { name })}</Typography>
          <Alert severity={"info"} sx={{ mt: 2 }}>
            {unbound.email_exists
              ? t("sora.sso.emailExists", { name })
              : t("sora.sso.notBoundDes", { name, account: unbound.name || name })}
          </Alert>
          <Button sx={{ mt: 3 }} fullWidth variant={"contained"} onClick={loginToBind}>
            {t("sora.sso.loginToBind")}
          </Button>
          <Button sx={{ mt: 1 }} fullWidth onClick={() => navigate("/session", { replace: true })}>
            {t("login.back")}
          </Button>
        </Box>
      )}
      {error && (
        <Box>
          <Typography variant={"h6"}>{t("sora.sso.failed", { name })}</Typography>
          <Alert severity={"error"} sx={{ mt: 2 }}>
            {error}
          </Alert>
          <Button
            sx={{ mt: 3 }}
            fullWidth
            variant={"contained"}
            onClick={() => navigate("/session", { replace: true })}
          >
            {t("sora.sso.backToLogin")}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default SoraSSOCallback;
