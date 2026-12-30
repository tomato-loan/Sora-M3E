// 空盒 Sora: 第三方登录 settings (OIDC / GitHub / QQ 互联), replacing the Pro dialog.
import { ExpandMoreRounded } from "@mui/icons-material";
import { LoadingButton } from "@mui/lab";
import {
  Accordion,
  AccordionDetails,
  Box,
  FormControl,
  FormControlLabel,
  Link,
  ListItemText,
  Stack,
  styled,
  Switch,
  Typography,
} from "@mui/material";
import MuiAccordionSummary, { AccordionSummaryProps } from "@mui/material/AccordionSummary";
import { useContext, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { soraOIDCDiscover } from "../../../../api/sora_d.ts";
import { useAppDispatch } from "../../../../redux/hooks.ts";
import { isTrueVal } from "../../../../session/utils.ts";
import { Code } from "../../../Common/Code.tsx";
import { DenseFilledTextField, DenseSelect, StyledCheckbox } from "../../../Common/StyledComponents.tsx";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu.tsx";
import { NoMarginHelperText } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";

export const AccordionSummary = styled((props: AccordionSummaryProps) => <MuiAccordionSummary {...props} />)(
  ({ theme }) => ({
    fontSize: theme.typography.body2.fontSize,
    paddingLeft: theme.spacing(4),
    "& .MuiFormControlLabel-label": {
      fontSize: theme.typography.body2.fontSize,
    },
    "& .MuiCheckbox-root": {
      marginRight: theme.spacing(2),
    },
  }),
);

export const StyledAccordion = styled(Accordion)(({ theme }) => ({
  boxShadow: "none",
  border: `1px solid ${theme.palette.divider}`,
  "&::before": {
    display: "none",
  },
}));

export interface SettingSectionProps {}

const Field = ({
  k,
  label,
  des,
  required,
  type,
}: {
  k: string;
  label: string;
  des?: React.ReactNode;
  required?: boolean;
  type?: string;
}) => {
  const { values, setSettings } = useContext(SettingContext);
  return (
    <FormControl fullWidth>
      <DenseFilledTextField
        label={label}
        value={values[k] ?? ""}
        onChange={(e) => setSettings({ [k]: e.target.value })}
        required={required}
        type={type}
        autoComplete={type == "password" ? "new-password" : "off"}
      />
      {des && <NoMarginHelperText>{des}</NoMarginHelperText>}
    </FormControl>
  );
};

const SSOSettings = () => {
  const { t } = useTranslation("dashboard");
  const dispatch = useAppDispatch();
  const { values, setSettings } = useContext(SettingContext);
  const [expanded, setExpanded] = useState<string>("");
  const [discovering, setDiscovering] = useState(false);
  const base = (values.siteURL ?? "").split(",")[0].trim().replace(/\/+$/, "") || window.location.origin;
  const cb = (p: string) => `${base}/session/sso/${p}`;

  const providerBox = (id: string, label: string, children: React.ReactNode) => {
    const key = `sora_sso_${id}_enabled`;
    const on = isTrueVal(values[key]);
    return (
      <StyledAccordion
        expanded={expanded == id}
        onChange={(_e, ex) => setExpanded(ex ? id : "")}
        disableGutters
        TransitionProps={{ unmountOnExit: true }}
      >
        <AccordionSummary expandIcon={<ExpandMoreRounded />}>
          <Box sx={{ display: "flex", alignItems: "center" }}>
            <StyledCheckbox
              size={"small"}
              checked={on}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                setSettings({ [key]: e.target.checked ? "1" : "0" });
                if (e.target.checked) setExpanded(id);
              }}
            />
            <Typography variant={"body2"}>{label}</Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ display: "block" }}>
          <Stack spacing={2}>{children}</Stack>
        </AccordionDetails>
      </StyledAccordion>
    );
  };

  const discover = () => {
    const url = values.sora_sso_oidc_wellknown ?? "";
    if (!url) return;
    setDiscovering(true);
    dispatch(soraOIDCDiscover(url))
      .then((d) =>
        setSettings({
          sora_sso_oidc_auth_url: d.authorization_endpoint ?? "",
          sora_sso_oidc_token_url: d.token_endpoint ?? "",
          sora_sso_oidc_userinfo_url: d.userinfo_endpoint ?? "",
        }),
      )
      .catch(() => {})
      .finally(() => setDiscovering(false));
  };

  const req = (id: string) => isTrueVal(values[`sora_sso_${id}_enabled`]);

  return (
    <Stack spacing={2}>
      <FormControl fullWidth>
        <FormControlLabel
          control={
            <Switch
              checked={isTrueVal(values.sora_sso_auto_signup)}
              onChange={(e) => setSettings({ sora_sso_auto_signup: e.target.checked ? "1" : "0" })}
            />
          }
          label={t("vas.loginWithoutBinding")}
        />
        <NoMarginHelperText>{t("sora.ssoAutoSignupDes")}</NoMarginHelperText>
      </FormControl>
      {/* 空盒 Sora batch F: provider avatar → site avatar */}
      <FormControl fullWidth>
        <FormControlLabel
          control={
            <Switch
              checked={isTrueVal(values.sora_sso_avatar)}
              onChange={(e) => setSettings({ sora_sso_avatar: e.target.checked ? "1" : "0" })}
            />
          }
          label={t("soraF.ssoAvatar")}
        />
        <NoMarginHelperText>{t("soraF.ssoAvatarDes")}</NoMarginHelperText>
      </FormControl>
      <Box>
        {providerBox(
          "oidc",
          t("settings.oidc"),
          <>
            <NoMarginHelperText>
              <Trans
                i18nKey="sora.ssoOidcDes"
                ns={"dashboard"}
                values={{ url: cb("oidc") }}
                components={[<Code />, <Link href={"https://docs.cloudreve.org"} target={"_blank"} />]}
              />
            </NoMarginHelperText>
            <Field k={"sora_sso_oidc_name"} label={t("settings.logtoName")} des={t("sora.ssoNameDes")} />
            <Field k={"sora_sso_oidc_icon"} label={t("sora.ssoIcon")} des={t("sora.ssoIconDes")} />
            <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
              <Box sx={{ flexGrow: 1 }}>
                <Field
                  k={"sora_sso_oidc_wellknown"}
                  label={t("settings.oidcWellknownUrl")}
                  des={<Trans i18nKey="settings.oidcWellknownUrlDes" ns={"dashboard"} components={[<Code />]} />}
                />
              </Box>
              <LoadingButton
                sx={{ mt: 0.5, flexShrink: 0 }}
                variant={"outlined"}
                loading={discovering}
                onClick={discover}
              >
                <span>{t("settings.importFromWellknown")}</span>
              </LoadingButton>
            </Box>
            <Field k={"sora_sso_oidc_auth_url"} label={t("sora.ssoAuthUrl")} des={t("sora.ssoEndpointDes")} />
            <Field k={"sora_sso_oidc_token_url"} label={t("sora.ssoTokenUrl")} />
            <Field k={"sora_sso_oidc_userinfo_url"} label={t("sora.ssoUserinfoUrl")} />
            <Field
              k={"sora_sso_oidc_client_id"}
              label={t("settings.clientID")}
              des={t("settings.clientIDDes")}
              required={req("oidc")}
            />
            <Field
              k={"sora_sso_oidc_client_secret"}
              label={t("settings.clientSecret")}
              des={t("settings.clientSecretDes")}
              required={req("oidc")}
            />
            <Field
              k={"sora_sso_oidc_scopes"}
              label={t("settings.scope")}
              des={<Trans i18nKey="settings.scopeDes" ns={"dashboard"} components={[<Code />]} />}
            />
            <FormControl fullWidth>
              <DenseSelect
                value={values.sora_sso_oidc_auth_method || "auto"}
                onChange={(e) => setSettings({ sora_sso_oidc_auth_method: e.target.value as string })}
              >
                {["auto", "basic", "post"].map((v) => (
                  <SquareMenuItem key={v} value={v}>
                    <ListItemText slotProps={{ primary: { variant: "body2" } }}>
                      {t(`sora.ssoAuthMethod_${v}`)}
                    </ListItemText>
                  </SquareMenuItem>
                ))}
              </DenseSelect>
              <NoMarginHelperText>{t("sora.ssoAuthMethodDes")}</NoMarginHelperText>
            </FormControl>
            <FormControl fullWidth>
              <FormControlLabel
                control={
                  <Switch
                    checked={isTrueVal(values.sora_sso_oidc_pkce)}
                    onChange={(e) => setSettings({ sora_sso_oidc_pkce: e.target.checked ? "1" : "0" })}
                  />
                }
                label={"PKCE (S256)"}
              />
              <NoMarginHelperText>{t("sora.ssoPkceDes")}</NoMarginHelperText>
            </FormControl>
          </>,
        )}
        {providerBox(
          "github",
          "GitHub",
          <>
            <NoMarginHelperText>
              <Trans
                i18nKey="sora.ssoGithubDes"
                ns={"dashboard"}
                values={{ url: cb("github") }}
                components={[<Code />, <Link href={"https://github.com/settings/developers"} target={"_blank"} />]}
              />
            </NoMarginHelperText>
            <Field k={"sora_sso_github_client_id"} label={"Client ID"} required={req("github")} />
            <Field k={"sora_sso_github_client_secret"} label={"Client Secret"} required={req("github")} />
          </>,
        )}
        {providerBox(
          "qq",
          t("vas.qqConnect"),
          <>
            <NoMarginHelperText>
              <Trans
                i18nKey="vas.qqConnectHint"
                ns={"dashboard"}
                values={{ url: cb("qq") }}
                components={[<Link href={"https://connect.qq.com/"} target={"_blank"} />]}
              />
            </NoMarginHelperText>
            <Field k={"sora_sso_qq_app_id"} label={"APP ID"} required={req("qq")} />
            <Field k={"sora_sso_qq_app_key"} label={"APP Key"} required={req("qq")} />
          </>,
        )}
      </Box>
    </Stack>
  );
};

export default SSOSettings;
