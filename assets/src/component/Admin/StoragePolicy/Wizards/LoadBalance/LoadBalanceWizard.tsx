// 空盒 Sora: create a load balance storage policy.
import { Button } from "@mui/material";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StoragePolicy } from "../../../../../api/dashboard";
import { PolicyType } from "../../../../../api/explorer";
import { DenseFilledTextField } from "../../../../Common/StyledComponents";
import SettingForm from "../../../../Pages/Setting/SettingForm";
import { NoMarginHelperText } from "../../../Settings/Settings";
import { AddWizardProps } from "../../AddWizardDialog";
import LoadBalanceChildren from "./LoadBalanceChildren";

const LoadBalanceWizard = ({ onSubmit }: AddWizardProps) => {
  const { t } = useTranslation("dashboard");
  const formRef = useRef<HTMLFormElement>(null);
  const [policy, setPolicy] = useState<StoragePolicy>({
    id: 0,
    name: "",
    type: PolicyType.load_balance,
    file_name_rule: "{uid}_{randomkey8}_{originname}",
    settings: {
      sora_lb_children: [],
    },
    edges: {},
  });

  const handleSubmit = () => {
    if (!formRef.current?.checkValidity()) {
      formRef.current?.reportValidity();
      return;
    }
    if (!policy.settings?.sora_lb_children?.length) {
      return;
    }
    onSubmit(policy);
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit}>
      <SettingForm title={t("policy.name")} lgWidth={12}>
        <DenseFilledTextField
          fullWidth
          required
          value={policy.name}
          onChange={(e) => setPolicy({ ...policy, name: e.target.value })}
        />
        <NoMarginHelperText>{t("policy.policyName")}</NoMarginHelperText>
      </SettingForm>
      <SettingForm title={t("policy.childPolicy")} lgWidth={12}>
        <LoadBalanceChildren
          value={policy.settings?.sora_lb_children ?? []}
          onChange={(v) => setPolicy({ ...policy, settings: { ...policy.settings, sora_lb_children: v } })}
        />
        <NoMarginHelperText>{t("policy.loadBalanceDes")}</NoMarginHelperText>
      </SettingForm>
      <Button
        variant="contained"
        color="primary"
        sx={{ mt: 2 }}
        disabled={!policy.settings?.sora_lb_children?.length}
        onClick={handleSubmit}
      >
        {t("policy.create")}
      </Button>
    </form>
  );
};

export default LoadBalanceWizard;
