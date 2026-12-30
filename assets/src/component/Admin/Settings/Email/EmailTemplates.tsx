import { ExpandMoreRounded } from "@mui/icons-material";
import { Box, Typography } from "@mui/material";
import AccordionDetails from "@mui/material/AccordionDetails";
import React, { useContext } from "react";
import { useTranslation } from "react-i18next";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import { MagicVar } from "../../Common/MagicVarDialog.tsx";
import { SettingContext } from "../SettingWrapper.tsx";
import { SettingSection, SettingSectionContent } from "../Settings.tsx";
import { AccordionSummary, StyledAccordion } from "../UserSession/SSOSettings.tsx";
import EmailTemplateEditor from "./EmailTemplateEditor.tsx";
interface EmailTemplate {
  key: string;
  title: string;
  description: string;
  magicVars: MagicVar[];
}

const commonMagicVars: MagicVar[] = [
  {
    value: "settings.mainTitle",
    name: "{{ .CommonContext.SiteBasic.Name }}",
    example: "Cloudreve",
  },
  {
    value: "settings.siteDescription",
    name: "{{ .CommonContext.SiteBasic.Description }}",
    example: "Another Cloudreve instance",
  },
  {
    value: "settings.siteID",
    name: "{{ .CommonContext.SiteBasic.ID }}",
    example: "123e4567-e89b-12d3-a456-426614174000",
  },
  {
    value: "settings.logo",
    name: "{{ .CommonContext.Logo.Normal }}",
    example: "https://cloudreve.org/logo.svg",
  },
  {
    value: "settings.logo",
    name: "{{ .CommonContext.Logo.Light }}",
    example: "https://cloudreve.org/logo_light.svg",
  },
  {
    value: "settings.siteURL",
    name: "{{ .CommonContext.SiteUrl }}",
    example: "https://cloudreve.org",
  },
];

const userMagicVars: MagicVar[] = [
  {
    value: "policy.magicVar.uid",
    name: "{{ .User.ID }}",
    example: "2534",
  },
  {
    value: "application:login.email",
    name: "{{ .User.Email }}",
    example: "example@cloudreve.org",
  },
  {
    value: "application:setting.nickname",
    name: "{{ .User.Nick }}",
    example: "Aaron Liu",
  },
  {
    value: "user.usedStorage",
    name: "{{ .User.Storage }}",
    example: "123221000",
  },
];

const EmailTemplates: React.FC = () => {
  const { t } = useTranslation("dashboard");
  const { setSettings, values } = useContext(SettingContext);

  // Template setting keys
  const templateSettings = [
    {
      key: "mail_receipt_template",
      title: "receiptEmailTemplate",
      description: "receiptEmailTemplateDes",
      // 空盒 Sora: sent when an order is paid (增值服务)
      magicVars: [
        ...commonMagicVars,
        ...userMagicVars,
        { value: "soraVas.mvOrderName", name: "{{ .Order.Name }}", example: "10 GB 容量包" },
        { value: "soraVas.mvTradeNo", name: "{{ .Order.TradeNo }}", example: "SR2026122723000012345678" },
        { value: "soraVas.mvAmount", name: "{{ .Order.Amount }}", example: "¥9.90" },
        { value: "soraVas.mvMethod", name: "{{ .Order.Method }}", example: "支付宝" },
        { value: "soraVas.mvPaidAt", name: "{{ .Order.PaidAt }}", example: "2026-12-27 23:00:00" },
        { value: "soraVas.mvOrdersUrl", name: "{{ .Url }}", example: "https://cloudreve.org/shop?tab=orders" },
      ],
    },
    {
      // 空盒 Sora batch F: over-quota reminder (封禁缓冲期)
      key: "mail_overuse_template",
      title: "vas.overuseReminder",
      description: "soraF.overuseReminderDes",
      magicVars: [
        ...commonMagicVars,
        ...userMagicVars,
        { value: "settings.quotaUsed", name: "{{ .Used }}", example: "10.50 GB" },
        { value: "soraF.mvCapacity", name: "{{ .Total }}", example: "5.00 GB" },
        { value: "soraF.mvDeadline", name: "{{ .Deadline }}", example: "2027-01-01 12:00" },
        { value: "soraF.mvHomeUrl", name: "{{ .Url }}", example: "https://cloudreve.org/home" },
      ],
    },
    {
      key: "mail_activation_template",
      title: "activationEmailTemplate",
      description: "activationEmailTemplateDes",
      magicVars: [
        ...commonMagicVars,
        ...userMagicVars,
        {
          value: "settings.activateUrl",
          name: "{{ .Url }}",
          example: "https://cloudreve.org/activate",
        },
      ],
    },
    {
      key: "mail_exceed_quota_template",
      title: "quotaExceededEmailTemplate",
      description: "quotaExceededEmailTemplateDes",
      // 空盒 Sora: sent when an upload is rejected for insufficient capacity (max once per 24h per user)
      magicVars: [
        ...commonMagicVars,
        ...userMagicVars,
        {
          value: "settings.quotaUsed",
          name: "{{ .Used }}",
          example: "10.50 GB",
        },
        {
          value: "settings.quotaTotal",
          name: "{{ .Total }}",
          example: "10.00 GB",
        },
        {
          value: "settings.filesUrl",
          name: "{{ .Url }}",
          example: "https://cloudreve.org/home",
        },
      ],
    },
    {
      key: "mail_reset_template",
      title: "resetPasswordEmailTemplate",
      description: "resetPasswordEmailTemplateDes",
      magicVars: [
        ...commonMagicVars,
        ...userMagicVars,
        {
          value: "settings.resetUrl",
          name: "{{ .Url }}",
          example: "https://cloudreve.org/reset",
        },
      ],
    },
  ];

  return (
    <SettingSection>
      <Typography variant="h6" gutterBottom>
        {t("settings.emailTemplates")}
      </Typography>
      <SettingSectionContent>
        <Box>
          {templateSettings.map((template) => (
            <StyledAccordion disableGutters key={template.key} TransitionProps={{ unmountOnExit: true }}>
              <AccordionSummary expandIcon={<ExpandMoreRounded />}>
                <Typography>
                  {t(template.title.includes(".") ? template.title : "settings." + template.title)}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ display: "block" }}>
                <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                  {t(template.description.includes(".") ? template.description : "settings." + template.description)}{" "}
                </Typography>
                <SettingForm noContainer lgWidth={12}>
                  <Box sx={{ width: "100%" }}>
                    <EmailTemplateEditor
                      magicVars={template.magicVars || []}
                      value={values[template.key] || "[]"}
                      onChange={(value) => setSettings({ [template.key]: value })}
                      templateType={template.key}
                    />
                  </Box>
                </SettingForm>
              </AccordionDetails>
            </StyledAccordion>
          ))}
        </Box>
      </SettingSectionContent>
    </SettingSection>
  );
};

export default EmailTemplates;
