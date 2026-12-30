// 空盒 Sora: 易支付 (EPay) compatible payment provider settings (setting sora_vas_epay, JSON).
import {
  Alert,
  FormControl,
  FormControlLabel,
  FormGroup,
  ListItemText,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Code } from "../../../Common/Code.tsx";
import { DenseFilledTextField, DenseSelect, StyledCheckbox } from "../../../Common/StyledComponents.tsx";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu.tsx";
import { NoMarginHelperText } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";

interface EPayConfig {
  enabled: boolean;
  name: string;
  api_url: string;
  pid: string;
  key: string;
  methods: string[];
  mode: string;
}

const allMethods = ["alipay", "wxpay", "qqpay"];

const PaymentProviders = () => {
  const { t } = useTranslation("dashboard");
  const { values, setSettings } = useContext(SettingContext);
  const cfg: EPayConfig = useMemo(() => {
    try {
      return {
        enabled: false,
        name: "",
        api_url: "",
        pid: "",
        key: "",
        methods: [],
        mode: "submit",
        ...JSON.parse(values.sora_vas_epay || "{}"),
      };
    } catch (e) {
      return { enabled: false, name: "", api_url: "", pid: "", key: "", methods: [], mode: "submit" };
    }
  }, [values.sora_vas_epay]);
  const set = (patch: Partial<EPayConfig>) => setSettings({ sora_vas_epay: JSON.stringify({ ...cfg, ...patch }) });
  const base = (values.siteURL ?? "").split(",")[0].trim().replace(/\/+$/, "") || window.location.origin;

  const field = (k: keyof EPayConfig, label: string, des: string, type?: string) => (
    <FormControl fullWidth>
      <DenseFilledTextField
        label={label}
        type={type}
        autoComplete={type == "password" ? "new-password" : "off"}
        value={(cfg[k] as string) ?? ""}
        onChange={(e) => set({ [k]: e.target.value })}
        required={cfg.enabled && k != "name"}
      />
      <NoMarginHelperText>{des}</NoMarginHelperText>
    </FormControl>
  );

  return (
    <Stack spacing={2}>
      <FormControl fullWidth>
        <FormControlLabel
          control={<Switch checked={!!cfg.enabled} onChange={(e) => set({ enabled: e.target.checked })} />}
          label={t("soraVas.epay")}
        />
        <NoMarginHelperText>{t("soraVas.epayDes")}</NoMarginHelperText>
      </FormControl>
      {field("name", t("soraVas.epayName"), t("soraVas.epayNameDes"))}
      {field("api_url", t("soraVas.epayURL"), t("soraVas.epayURLDes"))}
      {field("pid", t("soraVas.epayPID"), t("soraVas.epayPIDDes"))}
      {field("key", t("soraVas.epayKey"), t("soraVas.epayKeyDes"), "password")}
      <FormControl fullWidth>
        <Typography variant={"body2"} sx={{ mb: 0.5 }}>
          {t("soraVas.epayMethods")}
        </Typography>
        <FormGroup row>
          {allMethods.map((m) => (
            <FormControlLabel
              key={m}
              control={
                <StyledCheckbox
                  size={"small"}
                  checked={cfg.methods.includes(m)}
                  onChange={(e) =>
                    set({
                      methods: e.target.checked
                        ? allMethods.filter((x) => x == m || cfg.methods.includes(x))
                        : cfg.methods.filter((x) => x != m),
                    })
                  }
                />
              }
              label={t(`application:soraVas.method_${m}`)}
            />
          ))}
        </FormGroup>
      </FormControl>
      <FormControl fullWidth>
        <DenseSelect value={cfg.mode || "submit"} onChange={(e) => set({ mode: e.target.value as string })}>
          {["submit", "mapi"].map((m) => (
            <SquareMenuItem value={m} key={m}>
              <ListItemText slotProps={{ primary: { variant: "body2" } }}>{t(`soraVas.epayMode_${m}`)}</ListItemText>
            </SquareMenuItem>
          ))}
        </DenseSelect>
        <NoMarginHelperText>{t("soraVas.epayModeDes")}</NoMarginHelperText>
      </FormControl>
      <Alert severity={"info"}>
        {t("soraVas.epayNotify")} <Code>{`${base}/api/v4/sora/vas/notify/epay`}</Code>
        <br />
        {t("soraVas.epayReturn")} <Code>{`${base}/shop/result`}</Code>
      </Alert>
    </Stack>
  );
};

export default PaymentProviders;
