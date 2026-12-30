// 空盒 Sora: load balance policy children editor in policy settings.
import { Typography } from "@mui/material";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { StoragePolicy } from "../../../../../api/dashboard";
import SettingForm from "../../../../Pages/Setting/SettingForm";
import { NoMarginHelperText, SettingSection, SettingSectionContent } from "../../../Settings/Settings";
import LoadBalanceChildren from "../../Wizards/LoadBalance/LoadBalanceChildren";
import { StoragePolicySettingContext } from "../StoragePolicySettingWrapper";

const LoadBalanceSection = () => {
  const { t } = useTranslation("dashboard");
  const { values, setPolicy } = useContext(StoragePolicySettingContext);
  return (
    <SettingSection>
      <Typography variant="h6" gutterBottom>
        {t("policy.load_balance")}
      </Typography>
      <SettingSectionContent>
        <SettingForm title={t("policy.childPolicy")} lgWidth={5}>
          <LoadBalanceChildren
            selfId={values.id}
            value={values.settings?.sora_lb_children ?? []}
            onChange={(v) =>
              setPolicy((p: StoragePolicy) => ({ ...p, settings: { ...p.settings, sora_lb_children: v } }))
            }
          />
          <NoMarginHelperText>{t("policy.loadBalanceDes")}</NoMarginHelperText>
        </SettingForm>
      </SettingSectionContent>
    </SettingSection>
  );
};

export default LoadBalanceSection;
