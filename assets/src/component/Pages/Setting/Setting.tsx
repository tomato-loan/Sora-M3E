import { PersonOutline } from "@mui/icons-material";
import { Box, Container } from "@mui/material";
import { useQueryState } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CSSTransition, SwitchTransition } from "react-transition-group";
import { getUserSettings } from "../../../api/api.ts";
import { UserSettings } from "../../../api/user.ts";
import { useAppDispatch } from "../../../redux/hooks.ts";
import { loadSiteConfig } from "../../../redux/thunks/site.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import ResponsiveTabs, { Tab } from "../../Common/ResponsiveTabs.tsx";
import EditSetting from "../../Icons/EditSetting.tsx";
import LockClosedOutlined from "../../Icons/LockClosedOutlined.tsx";
import PageContainer from "../PageContainer.tsx";
import PageHeader, { PageTabQuery } from "../PageHeader.tsx";
import PreferenceSetting from "./PreferenceSetting.tsx";
import ProfileSetting from "./ProfileSetting.tsx";
import SecuritySetting from "./Security/SecuritySetting.tsx";
import { LinkRounded } from "@mui/icons-material";
import { getSoraSSOProviders } from "../../../api/sora_d.ts";
import SoraSSOSetting from "./SoraSSOSetting.tsx";

export enum SettingPageTab {
  Profile = "profile",
  Preference = "preference",
  Security = "security",
  // 空盒 Sora: 账号绑定
  SSO = "sso",
}

const Setting = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [tab, setTab] = useQueryState(PageTabQuery);
  const [loading, setLoading] = useState(true);
  const [setting, setSetting] = useState<UserSettings | undefined>(undefined);
  const [ssoTab, setSsoTab] = useState(false);

  useEffect(() => {
    setLoading(true);
    dispatch(loadSiteConfig("login"));
    dispatch(getSoraSSOProviders())
      .then((r) => setSsoTab((r.providers ?? []).length > 0))
      .catch(() => {});
    dispatch(getUserSettings())
      .then((res) => {
        setSetting(res);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const tabs: Tab<SettingPageTab>[] = useMemo(() => {
    const res = [];
    res.push(
      ...[
        {
          label: t("application:setting.profile"),
          value: SettingPageTab.Profile,
          icon: <PersonOutline />,
        },
        {
          label: t("application:setting.preference"),
          value: SettingPageTab.Preference,
          icon: <EditSetting />,
        },
        {
          label: t("application:setting.security"),
          value: SettingPageTab.Security,
          icon: <LockClosedOutlined />,
        },
      ],
    );
    if (ssoTab || tab == SettingPageTab.SSO) {
      res.push({
        label: t("application:sora.sso.linkedAccounts"),
        value: SettingPageTab.SSO,
        icon: <LinkRounded />,
      });
    }
    return res;
  }, [t, ssoTab, tab]);

  return (
    <PageContainer>
      <Container maxWidth="lg">
        <PageHeader title={t("application:navbar.setting")} />
        <ResponsiveTabs
          value={tab ?? SettingPageTab.Profile}
          onChange={(_e, newValue) => setTab(newValue)}
          tabs={tabs}
        />
        <SwitchTransition>
          <CSSTransition
            addEndListener={(node, done) => node.addEventListener("transitionend", done, false)}
            classNames="fade"
            key={`${loading}`}
          >
            <Box>
              {loading && (
                <Box
                  sx={{
                    pt: 20,
                    height: "100%",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <FacebookCircularProgress />
                </Box>
              )}
              {!loading && setting && (
                <Box
                  sx={{
                    mt: 3,
                  }}
                >
                  {(!tab || tab == SettingPageTab.Profile) && (
                    <ProfileSetting setting={setting} setSetting={setSetting} />
                  )}
                  {tab == SettingPageTab.Preference && <PreferenceSetting setting={setting} setSetting={setSetting} />}
                  {tab == SettingPageTab.Security && <SecuritySetting setting={setting} setSetting={setSetting} />}
                  {tab == SettingPageTab.SSO && <SoraSSOSetting />}
                </Box>
              )}
            </Box>
          </CSSTransition>
        </SwitchTransition>
      </Container>
    </PageContainer>
  );
};

export default Setting;
