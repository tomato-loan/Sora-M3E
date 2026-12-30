import { createTheme, CssBaseline, GlobalStyles, styled, ThemeProvider, useMediaQuery, useTheme } from "@mui/material";
import { ThemeOptions } from "@mui/material/styles/createTheme";
import i18next from "i18next";
import { enqueueSnackbar, MaterialDesignContent, SnackbarProvider } from "notistack";
import { Suspense, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { useRegisterSW } from "virtual:pwa-register/react";
import FileIconSnackbar from "./component/Common/Snackbar/FileIconSnackbar.tsx";
import LoadingSnackbar from "./component/Common/Snackbar/LoadingSnackbar.tsx";
import { ServiceWorkerUpdateAction } from "./component/Common/Snackbar/snackbar.tsx";
import GlobalDialogs from "./component/Dialogs/GlobalDialogs.tsx";
import LoadingIndicator from "./m3/LoadingIndicator.tsx";
import { MotionConfig } from "motion/react";
import { rememberLoaderColors, useAccent } from "./m3/appearance.ts";
import { ACCENTS, SITE_ACCENT } from "./m3/scheme.ts";
import { buildM3ThemeOptions } from "./m3/theme.tsx";
import { seedFromThemeOptions, useSiteSeed } from "./m3/useM3Theme.ts";
import { useAppSelector } from "./redux/hooks.ts";
import { changeThemeColor } from "./util";

// Every theme in the app goes through the M3 Expressive builder. Admin-configured themes
// still work: their primary color becomes the seed when the user picks "站点配色", and the
// admin preview dialog renders through the same builder.
export const applyThemeWithOverrides = (themeConfig: ThemeOptions): ThemeOptions => {
  const mode = themeConfig?.palette?.mode === "dark" ? "dark" : "light";
  const seed = seedFromThemeOptions(themeConfig) ?? ACCENTS[0].seed;
  const opts = buildM3ThemeOptions({}, mode, seed);
  // The admin preview passes an already-created theme; hand back a created theme too.
  if ((themeConfig?.palette as any)?.getContrastText) {
    return createTheme(opts) as ThemeOptions;
  }
  return opts;
};

export const useGeneratedTheme = (preferedDark?: boolean, subTheme?: boolean) => {
  const darkMode = useAppSelector((state) => state.globalState.darkMode);
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const accent = useAccent();
  const siteSeed = useSiteSeed();
  // Compact window class (< 600dp): menus and dialogs become bottom sheets.
  const compact = useMediaQuery("(max-width:599.95px)");
  const mode =
    preferedDark !== undefined
      ? preferedDark
        ? "dark"
        : "light"
      : darkMode === undefined
        ? prefersDarkMode
          ? "dark"
          : "light"
        : darkMode
          ? "dark"
          : "light";
  const seed = useMemo(() => {
    if (accent === SITE_ACCENT && siteSeed) return siteSeed;
    return (ACCENTS.find((a) => a.key === accent) ?? ACCENTS[0]).seed;
  }, [accent, siteSeed]);

  const theme = useMemo(() => {
    const t = createTheme(buildM3ThemeOptions({}, mode, seed, compact && !subTheme));
    if (!subTheme) {
      changeThemeColor(t.m3.frame);
      rememberLoaderColors(t.m3.frame, t.m3.primary, t.m3.secondaryContainer);
    }
    return t;
  }, [mode, seed, subTheme, compact]);

  return theme;
};

const removeI18nCache = () => {
  Object.keys(localStorage).forEach(function (key) {
    if (key && key.startsWith("i18next_res_")) {
      localStorage.removeItem(key);
    }
  });
};

export const App = () => {
  const theme = useGeneratedTheme();
  const { t } = useTranslation();

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.log("SW registration error", error);
    },
  });

  useEffect(() => {
    if (needRefresh) {
      enqueueSnackbar({
        message: i18next.t("common:newVersionRefresh"),
        variant: "default",
        persist: true,
        action: ServiceWorkerUpdateAction(() => {
          updateServiceWorker(true);
          removeI18nCache();
        }),
      });
    }
  }, [needRefresh, updateServiceWorker]);

  return (
    <Suspense
      fallback={
        <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <ThemeProvider theme={theme}>
            <LoadingIndicator />
          </ThemeProvider>
        </div>
      }
    >
      <ThemeProvider theme={theme}>
        <MotionConfig reducedMotion="user">
          <AppContent />
        </MotionConfig>
      </ThemeProvider>
    </Suspense>
  );
};

// M3 snackbar: inverse surface, medium corners. Errors and warnings use their
// container colors so they read at a glance without shouting.
const StyledMaterialDesignContent = styled(MaterialDesignContent)(({ theme }) => ({
  "&.notistack-MuiContent": {
    borderRadius: 12,
    backgroundColor: theme.m3.inverseSurface,
    color: theme.m3.inverseOnSurface,
    boxShadow: theme.shadows[6],
    fontFamily: theme.typography.fontFamily,
    fontSize: "0.875rem",
    "& .MuiButton-root": {
      color: theme.m3.inversePrimary,
    },
  },
  "&.notistack-MuiContent-success": {
    backgroundColor: theme.m3.inverseSurface,
    "& > div > svg, & #notistack-snackbar > svg": {
      color: theme.palette.mode === "light" ? theme.m3.successContainer : theme.m3.success,
    },
  },
  "&.notistack-MuiContent-error": {
    backgroundColor: theme.m3.errorContainer,
    color: theme.m3.onErrorContainer,
    "& .MuiButton-root, & .MuiIconButton-root": {
      color: theme.m3.onErrorContainer,
    },
  },
  "&.notistack-MuiContent-warning": {
    backgroundColor: theme.m3.warningContainer,
    color: theme.m3.onWarningContainer,
    "& .MuiButton-root, & .MuiIconButton-root": {
      color: theme.m3.onWarningContainer,
    },
  },
}));

const AppContent = () => {
  const title = useAppSelector((state) => state.siteConfig.basic.config.title);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const scrollBar = {
    "&::-webkit-scrollbar-button": {
      width: 0,
      height: 0,
    },
    "&::-webkit-scrollbar-corner": {
      background: "0 0",
    },
    "&::-webkit-scrollbar-thumb": {
      borderRadius: 4,
      backgroundColor: "transparent",
    },
    "&::-webkit-scrollbar-track": {
      borderRadius: 4,
    },
    "&::-webkit-scrollbar-track:hover": {
      backgroundColor: theme.palette.action.hover,
    },
    "&::-webkit-scrollbar-thumb:hover": {
      backgroundColor: theme.palette.primary.main + "!important",
    },
    "& :hover::-webkit-scrollbar-thumb,:hover>:first-child::-webkit-scrollbar-thumb": {
      backgroundColor: theme.m3.outlineVariant,
    },
    "&::-webkit-scrollbar ": {
      width: 8,
      height: 8,
    },
  };

  useEffect(() => {
    const loader = document.getElementById("app-loader");
    if (loader) loader.style.display = "none";
  }, []);

  return (
    <>
      <CssBaseline />
      <GlobalStyles
        styles={() => ({
          html: {
            scrollbarWidth: isMobile ? "initial" : "thin",
            //scrollbarColor: theme.palette.action.selected + " transparent",
          },
          ...(isMobile ? undefined : scrollBar),
          body: {
            overflowY: isMobile ? "initial" : "hidden",
          },
          ...(isMobile && {
            ".notistack-SnackbarContainer": { bottom: "calc(92px + env(safe-area-inset-bottom)) !important" },
          }),
          ".highlight-marker": {
            backgroundColor: "#ffc1079e",
            borderRadius: "4px",
            boxShadow: "0 0 0 2px #ffc1079e",
          },
        })}
      />
      <SnackbarProvider
        anchorOrigin={{
          horizontal: "left",
          vertical: "bottom",
        }}
        Components={{
          success: StyledMaterialDesignContent,
          error: StyledMaterialDesignContent,
          warning: StyledMaterialDesignContent,
          loading: LoadingSnackbar,
          default: StyledMaterialDesignContent,
          file: FileIconSnackbar,
        }}
      >
        <GlobalDialogs />
        <Outlet />
      </SnackbarProvider>
    </>
  );
};
