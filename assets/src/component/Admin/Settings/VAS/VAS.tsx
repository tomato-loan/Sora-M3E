// 空盒 Sora: 增值服务 settings, rewritten from the Pro-only placeholder.
import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputAdornment,
  Menu,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { bindMenu, bindTrigger, usePopupState } from "material-ui-popup-state/hooks";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { isTrueVal } from "../../../../session/utils.ts";
import { DenseFilledTextField } from "../../../Common/StyledComponents.tsx";
import { SquareMenuItem } from "../../../FileManager/ContextMenu/ContextMenu.tsx";
import SettingForm from "../../../Pages/Setting/SettingForm.tsx";
import { NoMarginHelperText, SettingSection, SettingSectionContent } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";
import GiftCodes from "./GiftCodes.tsx";
import GroupProducts from "./GroupProducts.tsx";
import PaymentProviders from "./PaymentProviders.tsx";
import StorageProducts from "./StorageProducts.tsx";

interface CurrencyOption {
  code: string;
  symbol: string;
  unit: number;
  label: string;
}

const currencies: CurrencyOption[] = [
  { code: "CNY", symbol: "¥", unit: 100, label: "人民币 CNY" },
  { code: "HKD", symbol: "HK$", unit: 100, label: "港币 HKD" },
  { code: "USD", symbol: "$", unit: 100, label: "US Dollar USD" },
  { code: "EUR", symbol: "€", unit: 100, label: "Euro EUR" },
  { code: "JPY", symbol: "¥", unit: 1, label: "日本円 JPY" },
];

export const VasSettingKeys = [
  "sora_vas_enabled",
  "sora_vas_shop_nav",
  "sora_vas_currency_code",
  "sora_vas_currency_symbol",
  "sora_vas_currency_unit",
  "sora_vas_points_name",
  "sora_vas_points_price",
  "sora_vas_signup_points",
  "sora_vas_checkin_points",
  "sora_vas_checkin_storage",
  "sora_vas_products",
  "sora_vas_epay",
  "sora_vas_order_ttl",
  "siteURL",
  // 空盒 Sora batch F
  "sora_share_sell",
  "sora_share_commission",
  "sora_share_anon_purchase",
  "sora_vas_ban_buffer",
];

const VAS = () => {
  const { t } = useTranslation("dashboard");
  const { formRef, setSettings, values } = useContext(SettingContext);
  const currencyPopupState = usePopupState({ variant: "popover", popupId: "currencySelector" });

  const text = (k: string, label: string, des: string, type?: string, adornment?: string) => (
    <SettingForm title={label} lgWidth={5}>
      <FormControl fullWidth>
        <DenseFilledTextField
          type={type}
          value={values[k] ?? ""}
          onChange={(e) => setSettings({ [k]: e.target.value })}
          slotProps={{
            htmlInput: type == "number" ? { min: 0 } : undefined,
            input: adornment
              ? { endAdornment: <InputAdornment position="end">{adornment}</InputAdornment> }
              : undefined,
          }}
          required={type == "number"}
        />
        <NoMarginHelperText>{des}</NoMarginHelperText>
      </FormControl>
    </SettingForm>
  );

  const toggle = (k: string, label: string, des: string) => (
    <SettingForm lgWidth={5}>
      <FormControl fullWidth>
        <FormControlLabel
          control={
            <Switch
              checked={isTrueVal(values[k])}
              onChange={(e) => setSettings({ [k]: e.target.checked ? "1" : "0" })}
            />
          }
          label={label}
        />
        <NoMarginHelperText>{des}</NoMarginHelperText>
      </FormControl>
    </SettingForm>
  );

  const pointsName = values.sora_vas_points_name || t("soraVas.pointsDefault");

  return (
    <Box component={"form"} ref={formRef} onSubmit={(e) => e.preventDefault()}>
      <Stack spacing={5}>
        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("settings.creditAndVAS")}
          </Typography>
          <SettingSectionContent>
            {toggle("sora_vas_enabled", t("soraVas.enable"), t("soraVas.enableDes"))}
            {toggle("sora_vas_shop_nav", t("settings.shopNavEnabled"), t("settings.shopNavEnabledDes"))}
            {text("sora_vas_points_name", t("soraVas.pointsName"), t("soraVas.pointsNameDes"))}
            {text("sora_vas_points_price", t("settings.creditPrice"), t("soraVas.pointsPriceDes"), "number")}
            {text(
              "sora_vas_signup_points",
              t("soraVas.signupPoints", { name: pointsName }),
              t("soraVas.signupPointsDes"),
              "number",
            )}
            {text(
              "sora_vas_checkin_points",
              t("soraVas.checkinPoints", { name: pointsName }),
              t("soraVas.checkinPointsDes"),
              "number",
            )}
            {toggle("sora_vas_checkin_storage", t("soraVas.checkinStorage"), t("soraVas.checkinStorageDes"))}
            {text(
              "sora_vas_order_ttl",
              t("soraVas.orderTTL"),
              t("soraVas.orderTTLDes"),
              "number",
              t("soraVas.minutes"),
            )}
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("settings.paymentSettings")}
          </Typography>
          <SettingSectionContent>
            <SettingForm title={t("settings.currencyCode")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  value={values.sora_vas_currency_code ?? ""}
                  onChange={(e) => setSettings({ sora_vas_currency_code: e.target.value.toUpperCase() })}
                  required
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Button {...bindTrigger(currencyPopupState)}>{t("settings.selectCurrency")}</Button>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <NoMarginHelperText>{t("soraVas.currencyCodeDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
            <Menu {...bindMenu(currencyPopupState)}>
              {currencies.map((c) => (
                <SquareMenuItem
                  key={c.code}
                  dense
                  onClick={() => {
                    setSettings({
                      sora_vas_currency_code: c.code,
                      sora_vas_currency_symbol: c.symbol,
                      sora_vas_currency_unit: `${c.unit}`,
                    });
                    currencyPopupState.close();
                  }}
                >
                  {c.label}
                </SquareMenuItem>
              ))}
            </Menu>
            {text("sora_vas_currency_symbol", t("settings.currencySymbol"), t("settings.currencySymbolDes"))}
            {text("sora_vas_currency_unit", t("settings.currencyUnit"), t("settings.currencyUnitDes"), "number")}
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                {t("settings.paymentProviders")}
              </Typography>
              <SettingForm lgWidth={6}>
                <PaymentProviders />
              </SettingForm>
            </Box>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("settings.storageProductSettings")}
          </Typography>
          <SettingSectionContent>
            <SettingForm lgWidth={12}>
              <FormControl fullWidth>
                <StorageProducts />
                <NoMarginHelperText>{t("settings.storageProductsDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("settings.groupProductSettings")}
          </Typography>
          <SettingSectionContent>
            <SettingForm lgWidth={12}>
              <FormControl fullWidth>
                <GroupProducts />
                <NoMarginHelperText>{t("settings.groupProductsDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        {/* 空盒 Sora batch F: 付费分享 */}
        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("soraF.paidShares")}
          </Typography>
          <SettingSectionContent>
            {toggle("sora_share_sell", t("vas.allowSellShares"), t("soraF.allowSellSharesDes", { name: pointsName }))}
            {text("sora_share_commission", t("vas.creditPriceRatio"), t("vas.creditPriceRatioDes"), "number", "%")}
            {toggle("sora_share_anon_purchase", t("vas.anonymousPurchase"), t("soraF.anonymousPurchaseDes"))}
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("vas.otherSettings")}
          </Typography>
          <SettingSectionContent>
            {text(
              "sora_vas_ban_buffer",
              t("vas.banBufferPeriod"),
              t("soraF.banBufferDes"),
              "number",
              t("soraF.seconds"),
            )}
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom>
            {t("soraVas.redeemCodes")}
          </Typography>
          <SettingSectionContent>
            <GiftCodes />
          </SettingSectionContent>
        </SettingSection>
      </Stack>
    </Box>
  );
};

export default VAS;
