// 空盒 Sora: audit log (事件) settings, rewritten from the Pro-only placeholder.
import {
  Box,
  Checkbox,
  Divider,
  FormControl,
  FormControlLabel,
  FormGroup,
  Grid,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AuditLogType } from "../../../../api/explorer";
import { isTrueVal } from "../../../../session/utils.ts";
import { DenseFilledTextField } from "../../../Common/StyledComponents.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import { NoMarginHelperText, SettingSection, SettingSectionContent, StyledInputAdornment } from "../Settings";
import { SettingContext } from "../SettingWrapper";

// Event types that 空盒 Sora records.
export const supportedAuditTypes: number[] = [
  AuditLogType.server_start,
  AuditLogType.user_signup,
  AuditLogType.user_login_failed,
  AuditLogType.user_login,
  AuditLogType.user_token_refresh,
  AuditLogType.user_logout,
  AuditLogType.file_create,
  AuditLogType.file_rename,
  AuditLogType.entity_uploaded,
  AuditLogType.copy_to,
  AuditLogType.move_to,
  AuditLogType.delete_file,
  AuditLogType.move_to_trash,
  AuditLogType.restore_file,
  AuditLogType.share,
  AuditLogType.share_link_viewed,
  AuditLogType.edit_share,
  AuditLogType.delete_share,
  AuditLogType.change_nick,
  AuditLogType.change_avatar,
  AuditLogType.change_password,
  AuditLogType.enable_2fa,
  AuditLogType.disable_2fa,
  AuditLogType.report_abuse,
  AuditLogType.link_account,
  AuditLogType.unlink_account,
  AuditLogType.admin_setting_change,
  AuditLogType.admin_user_change,
  AuditLogType.admin_group_change,
  AuditLogType.admin_share_delete,
  AuditLogType.admin_abuse_handle,
  // 空盒 Sora: 增值服务
  AuditLogType.payment_created,
  AuditLogType.points_change,
  AuditLogType.payment_paid,
  AuditLogType.payment_fulfilled,
  AuditLogType.payment_fulfill_failed,
  AuditLogType.storage_added,
  AuditLogType.group_changed,
  AuditLogType.redeem_gift_code,
  // 空盒 Sora batch F
  AuditLogType.user_exceed_quota_notified,
  AuditLogType.user_frozen,
  AuditLogType.user_unfrozen,
  AuditLogType.share_purchased,
];

// Categorize audit events
export const eventCategories = {
  system: {
    title: "settings.systemEvents",
    description: "settings.systemEventsDes",
    events: [AuditLogType.server_start],
  },
  user: {
    title: "settings.userEvents",
    description: "settings.userEventsDes",
    events: [
      AuditLogType.user_signup,
      AuditLogType.user_activated,
      AuditLogType.user_login,
      AuditLogType.user_login_failed,
      AuditLogType.user_token_refresh,
      AuditLogType.user_logout,
      AuditLogType.user_changed,
      AuditLogType.user_exceed_quota_notified,
      AuditLogType.user_frozen,
      AuditLogType.user_unfrozen,
      AuditLogType.change_nick,
      AuditLogType.change_avatar,
      AuditLogType.change_password,
      AuditLogType.enable_2fa,
      AuditLogType.disable_2fa,
      AuditLogType.add_passkey,
      AuditLogType.remove_passkey,
      AuditLogType.link_account,
      AuditLogType.unlink_account,
      AuditLogType.report_abuse,
      AuditLogType.oauth_grant_create,
      AuditLogType.oauth_token_exchange,
      AuditLogType.oauth_grant_revoke,
    ],
  },
  file: {
    title: "settings.fileEvents",
    description: "settings.fileEventsDes",
    events: [
      AuditLogType.file_create,
      AuditLogType.file_imported,
      AuditLogType.file_rename,
      AuditLogType.set_file_permission,
      AuditLogType.entity_uploaded,
      AuditLogType.entity_downloaded,
      AuditLogType.copy_from,
      AuditLogType.copy_to,
      AuditLogType.move_to,
      AuditLogType.delete_file,
      AuditLogType.move_to_trash,
      AuditLogType.restore_file,
      AuditLogType.update_metadata,
      AuditLogType.get_direct_link,
      AuditLogType.delete_direct_link,
      AuditLogType.update_view,
    ],
  },
  share: {
    title: "settings.shareEvents",
    description: "settings.shareEventsDes",
    events: [
      AuditLogType.share,
      AuditLogType.share_link_viewed,
      AuditLogType.edit_share,
      AuditLogType.delete_share,
      AuditLogType.share_purchased,
    ],
  },
  payment: {
    title: "settings.paymentEvents",
    description: "settings.paymentEventsDes",
    events: [
      AuditLogType.payment_created,
      AuditLogType.payment_paid,
      AuditLogType.payment_fulfilled,
      AuditLogType.payment_fulfill_failed,
      AuditLogType.points_change,
      AuditLogType.storage_added,
      AuditLogType.group_changed,
      AuditLogType.redeem_gift_code,
    ],
  },
  admin: {
    title: "settings.adminEvents",
    description: "settings.adminEventsDes",
    events: [
      AuditLogType.admin_setting_change,
      AuditLogType.admin_user_change,
      AuditLogType.admin_group_change,
      AuditLogType.admin_share_delete,
      AuditLogType.admin_abuse_handle,
    ],
  },
};

// Get event name from AuditLogType
export const getEventName = (eventType: number): string => {
  return Object.entries(AuditLogType).find(([_, value]) => value === eventType)?.[0] || `event_${eventType}`;
};

const parseTypes = (v?: string): Set<number> =>
  new Set(
    (v ?? "")
      .split(",")
      .map((s) => parseInt(s.trim()))
      .filter((n) => !isNaN(n)),
  );

const Events = () => {
  const { t } = useTranslation("dashboard");
  const { formRef, setSettings, values } = useContext(SettingContext);

  const enabledTypes = useMemo(() => parseTypes(values.sora_audit_types), [values.sora_audit_types]);
  const auditOn = isTrueVal(values.sora_audit_enabled);

  const saveTypes = (next: Set<number>) => {
    setSettings({
      sora_audit_types: Array.from(next)
        .sort((a, b) => a - b)
        .join(","),
    });
  };

  const toggle = (type: number, on: boolean) => {
    const next = new Set(enabledTypes);
    if (on) next.add(type);
    else next.delete(type);
    saveTypes(next);
  };

  const toggleAll = (types: number[], on: boolean) => {
    const next = new Set(enabledTypes);
    types.forEach((tp) => (on ? next.add(tp) : next.delete(tp)));
    saveTypes(next);
  };

  return (
    <Box component={"form"} ref={formRef} onSubmit={(e) => e.preventDefault()}>
      <Stack spacing={5}>
        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("settings.auditLog")}
          </Typography>
          <SettingSectionContent>
            <SettingForm lgWidth={5}>
              <FormControl fullWidth>
                <FormControlLabel
                  control={
                    <Switch
                      checked={auditOn}
                      onChange={(e) => setSettings({ sora_audit_enabled: e.target.checked ? "1" : "0" })}
                    />
                  }
                  label={t("settings.enableAuditLog")}
                />
                <NoMarginHelperText>{t("settings.auditLogDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
            <SettingForm title={t("settings.auditLogRetention")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  value={values.sora_audit_retention_days ?? ""}
                  onChange={(e) => setSettings({ sora_audit_retention_days: e.target.value })}
                  type={"number"}
                  inputProps={{ step: 1, min: 0 }}
                  InputProps={{
                    endAdornment: <StyledInputAdornment position="end">{t("settings.days")}</StyledInputAdornment>,
                  }}
                  required
                />
                <NoMarginHelperText>{t("settings.auditLogRetentionDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        {auditOn && (
          <SettingSection>
            <Typography variant="h6" gutterBottom>
              {t("settings.auditLogTypes")}
            </Typography>
            {Object.entries(eventCategories).map(([categoryKey, category]) => {
              const types = category.events.filter((e) => supportedAuditTypes.includes(e));
              if (types.length == 0) return null;
              const allOn = types.every((tp) => enabledTypes.has(tp));
              const someOn = types.some((tp) => enabledTypes.has(tp));
              return (
                <SettingSection key={categoryKey}>
                  <Box>
                    <Typography variant="subtitle1">{t(category.title)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t(category.description)}
                    </Typography>
                  </Box>

                  <SettingSectionContent>
                    <FormControl component="fieldset">
                      <FormGroup>
                        <FormControlLabel
                          slotProps={{ typography: { variant: "body2" } }}
                          control={
                            <Checkbox
                              size={"small"}
                              checked={allOn}
                              indeterminate={!allOn && someOn}
                              onChange={(e) => toggleAll(types, e.target.checked)}
                            />
                          }
                          label={t("settings.toggleAll")}
                        />
                        <NoMarginHelperText>{t("settings.toggleAllDes")}</NoMarginHelperText>
                      </FormGroup>
                    </FormControl>
                    <Grid container spacing={1}>
                      {types.map((eventType) => (
                        <Grid item xs={12} sm={6} md={4} lg={3} key={eventType}>
                          <FormControlLabel
                            slotProps={{ typography: { variant: "body2" } }}
                            control={
                              <Checkbox
                                size={"small"}
                                checked={enabledTypes.has(eventType)}
                                onChange={(e) => toggle(eventType, e.target.checked)}
                              />
                            }
                            label={t(`settings.event.${getEventName(eventType)}`, getEventName(eventType))}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </SettingSectionContent>
                  <Divider sx={{ mt: 1 }} />
                </SettingSection>
              );
            })}
          </SettingSection>
        )}

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("nav.abuseReport")}
          </Typography>
          <SettingSectionContent>
            <SettingForm lgWidth={5}>
              <FormControl fullWidth>
                <FormControlLabel
                  control={
                    <Switch
                      checked={isTrueVal(values.sora_abuse_report_enabled)}
                      onChange={(e) => setSettings({ sora_abuse_report_enabled: e.target.checked ? "1" : "0" })}
                    />
                  }
                  label={t("settings.enableAbuseReport")}
                />
                <NoMarginHelperText>{t("settings.enableAbuseReportDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>
      </Stack>
    </Box>
  );
};

export default Events;
