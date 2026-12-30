import { Box, Container, Paper, Typography, useMediaQuery, useTheme } from "@mui/material";
import { MorphShape } from "../../m3/ui/Shape.tsx";
import { Outlet, useNavigation } from "react-router-dom";
import { useAppSelector } from "../../redux/hooks.ts";
import AutoHeight from "../Common/AutoHeight.tsx";
import CircularProgress from "../Common/CircularProgress.tsx";
import LanguageSwitcher from "../Common/LanguageSwitcher.tsx";
import AppearanceButton from "../../m3/AppearancePanel.tsx";
import PoweredBy from "./PoweredBy.tsx";
import Logo from "../Common/Logo.tsx";
import { ConnectingLine, OAuthAppCard } from "./OauthAppCard.tsx";

const Loading = () => {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        pt: 7,
        pb: 9,
      }}
    >
      <CircularProgress />
    </Box>
  );
};

const HeadlessFrame = () => {
  const loading = useAppSelector((state) => state.globalState.loading.headlessFrame);
  const { headless_footer, headless_bottom } = useAppSelector(
    (state) => state.siteConfig.basic?.config?.custom_html ?? {},
  );
  const oauthApp = useAppSelector((state) => state.globalState.oauthApp);
  const oauthAppLoading = useAppSelector((state) => state.globalState.oauthAppLoading);
  let navigation = useNavigation();

  const showOAuthCard = oauthApp || oauthAppLoading;

  const siteTitle = useAppSelector((state) => state.siteConfig.basic?.config?.title);
  const theme = useTheme();
  const wide = useMediaQuery("(min-width:900px)");

  const hero = (
    <Box
      aria-hidden={false}
      sx={{
        position: "relative",
        overflow: "hidden",
        bgcolor: theme.m3.primaryContainer,
        color: theme.m3.onPrimaryContainer,
        borderRadius: wide ? "48px" : "0 0 40px 40px",
        m: wide ? 2 : 0,
        mr: wide ? 0 : 0,
        minHeight: wide ? "calc(100% - 32px)" : 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        px: wide ? 6 : 3,
        pt: wide ? 6 : "calc(env(safe-area-inset-top) + 16px)",
        pb: wide ? 7 : 5,
        isolation: "isolate",
      }}
    >
      <MorphShape
        shapes={["cookie9", "flower", "softBurst", "clover4"]}
        interval={2600}
        size={wide ? 460 : 170}
        spin={40}
        color={theme.m3.primary}
        sx={{ position: "absolute", right: wide ? -120 : -50, top: wide ? -90 : -60, zIndex: -1 }}
      />
      <MorphShape
        shapes={["pill", "oval", "arch"]}
        interval={3300}
        size={wide ? 220 : 64}
        color={theme.m3.tertiaryContainer}
        sx={{
          position: "absolute",
          right: wide ? 220 : 120,
          bottom: wide ? 120 : 40,
          zIndex: -1,
          rotate: "-24deg",
          animation: "m3-float 6s ease-in-out infinite",
        }}
      />
      {wide && (
        <MorphShape
          shapes={["sunny", "cookie4", "gem"]}
          interval={2900}
          size={wide ? 120 : 64}
          spin={16}
          color={theme.m3.surfaceContainerLowest}
          sx={{
            position: "absolute",
            left: wide ? 56 : 24,
            top: wide ? 64 : "calc(env(safe-area-inset-top) + 20px)",
            zIndex: -1,
            opacity: 0.9,
          }}
        />
      )}
      <Typography
        component="div"
        sx={{
          fontSize: wide ? "clamp(4.5rem, 9vw, 8rem)" : "2.375rem",
          lineHeight: 0.98,
          fontWeight: 800,
          letterSpacing: "-0.03em",
          animation: "m3-rise 900ms var(--m3-spring-default-spatial) both",
        }}
      >
        {siteTitle || "Cloudreve"}
      </Typography>
    </Box>
  );

  return (
    <Box
      sx={{
        backgroundColor: (theme) => theme.m3.frame,
        flexGrow: 1,
        height: "100vh",
        "@supports (height: 100dvh)": { height: "100dvh" },
        overflow: "auto",
        "@keyframes m3-float": { "0%,100%": { translate: "0 0" }, "50%": { translate: "0 -14px" } },
      }}
    >
      <Box
        sx={{
          minHeight: "100%",
          display: wide ? "grid" : "block",
          gridTemplateColumns: wide ? "minmax(0, 1.1fr) minmax(420px, 1fr)" : undefined,
        }}
      >
        {wide ? (
          <Box sx={{ position: "sticky", top: 0, height: "100vh", "@supports (height: 100dvh)": { height: "100dvh" } }}>
            {hero}
          </Box>
        ) : (
          hero
        )}
        <Container
          maxWidth={"xs"}
          sx={{ display: "flex", flexDirection: "column", justifyContent: "center", px: wide ? 3 : 1.5 }}
        >
          <Box sx={{ width: "100%", py: wide ? 4 : 0, mt: wide ? 0 : -4, position: "relative", zIndex: 1 }}>
            {/* OAuth App Card - shown above the login panel */}
            {showOAuthCard && (
              <>
                <OAuthAppCard app={oauthApp} loading={!!oauthAppLoading && !oauthApp} />
                <ConnectingLine />
              </>
            )}
            <Paper
              elevation={0}
              className="m3-vt-hero"
              sx={{
                borderRadius: "32px",
                bgcolor: theme.m3.surfaceContainerLowest,
                boxShadow: wide ? "none" : theme.shadows[2],
                padding: (theme) => `${theme.spacing(2.5)} ${theme.spacing(3)} ${theme.spacing(3)}`,
                // Entrance on a fresh load only; arriving from another page the view transition
                // already grows the card out of the button that was pressed.
                "html:not([data-nav-dir]) &": {
                  animation: "m3-rise 760ms var(--m3-spring-default-spatial) 60ms both",
                },
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  mb: 2,
                }}
              >
                <Logo
                  sx={{
                    maxWidth: "40%",
                    maxHeight: "40px",
                  }}
                />
                <Box sx={{ display: "flex", alignItems: "center" }}>
                  <AppearanceButton size="medium" />
                  {/* 语言切换按钮 */}
                  <LanguageSwitcher />
                </Box>
              </Box>
              <AutoHeight>
                <div>
                  <Box
                    sx={{
                      display: loading || navigation.state !== "idle" ? "none" : "block",
                    }}
                  >
                    <Outlet />
                    {headless_bottom && (
                      <Box sx={{ width: "100%" }}>
                        <div dangerouslySetInnerHTML={{ __html: headless_bottom }} />
                      </Box>
                    )}
                  </Box>
                  {(loading || navigation.state !== "idle") && <Loading />}
                </div>
              </AutoHeight>
            </Paper>
          </Box>
          <PoweredBy footerHtml={headless_footer} />
        </Container>
      </Box>
    </Box>
  );
};

export default HeadlessFrame;
