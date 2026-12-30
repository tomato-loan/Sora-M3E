import { Box, styled, useMediaQuery, useTheme } from "@mui/material";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigation } from "react-router-dom";
import { prefersReducedMotion, spring } from "../../../m3/motion.ts";
import { CSSTransition, SwitchTransition } from "react-transition-group";
import { GroupPermission } from "../../../api/user.ts";
import { useAppSelector } from "../../../redux/hooks.ts";
import SessionManager from "../../../session";
import { GroupBS } from "../../../session/utils.ts";
import FacebookCircularProgress from "../../Common/CircularProgress.tsx";
import { PageVariant, PageVariantContext } from "../NavBarFrame.tsx";
import { DrawerHeaderContainer } from "./DrawerHeader.tsx";
import { motion } from "motion/react";
import { SP } from "../../../m3/ui/springs.ts";

const HAS_VT = typeof document !== "undefined" && "startViewTransition" in document;

const StyledLoadingContainer = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
  height: "100%",
}));

export const PageLoading = () => {
  return (
    <StyledLoadingContainer>
      <FacebookCircularProgress />
    </StyledLoadingContainer>
  );
};

const AppMain = () => {
  const open = useAppSelector((state) => state.globalState.drawerOpen);
  const drawerWidth = useAppSelector((state) => state.globalState.drawerWidth);
  const [innerHeight, setInnerHeight] = useState(window.innerHeight);
  let navigation = useNavigation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const pageVariant = useContext(PageVariantContext);
  const isDashboard = pageVariant == PageVariant.dashboard;
  const user = SessionManager.currentLoginOrNull();
  const isLoggedIn = !!user;
  const { pathname } = useLocation();
  const topSegment = pathname.split("/").slice(0, 3).join("/");
  const isAdmin = useMemo(() => {
    return GroupBS(user?.user).enabled(GroupPermission.is_admin);
  }, [user?.user?.group?.permission]);

  useEffect(() => {
    const handleResize = () => {
      setInnerHeight(window.innerHeight);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <Box
      sx={(theme) => ({
        flexGrow: 1,
        transition: theme.transitions.create("margin", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.leavingScreen,
        }),
        marginRight: isMobile ? 0 : 2,
        marginLeft: isMobile ? 0 : `-${drawerWidth - 16}px`,
        ...(open && {
          transition: theme.transitions.create("margin", {
            easing: theme.transitions.easing.easeOut,
            duration: theme.transitions.duration.enteringScreen,
          }),
          marginLeft: 0,
        }),
        // Desktop: the frame is exactly one viewport tall and each page scrolls inside it.
        // Mobile: the document scrolls, so the page must never be clipped.
        height: isMobile ? "auto" : `${innerHeight}px`,
        minHeight: isMobile ? "100vh" : 0,
        "@supports (height: 100dvh)": isMobile ? { minHeight: "100dvh" } : { height: "100dvh" },
        display: "flex",
        flexDirection: "column",
        width: "100%",
        minWidth: 0,
        overflowX: isMobile ? "clip" : "hidden",
        paddingBottom: isMobile ? "env(safe-area-inset-bottom)" : 0,
        overflowY: isMobile ? "visible" : "hidden",
      })}
      component={"main"}
    >
      <DrawerHeaderContainer />
      <SwitchTransition>
        <CSSTransition
          addEndListener={(node, done) => node.addEventListener("transitionend", done, false)}
          classNames="fade"
          key={navigation.state !== "idle" ? "loading" : "idle"}
        >
          {navigation.state !== "idle" ? (
            <PageLoading />
          ) : isDashboard && !isAdmin ? (
            <Navigate to={"/home"} />
          ) : (
            // Page body. Where View Transitions exist the shared-axis move between pages runs
            // there (m3-vt-page, see pageTransition.ts); elsewhere it enters on a spatial spring.
            <motion.div
              key={topSegment}
              className="m3-vt-page"
              initial={HAS_VT ? false : { opacity: 0, y: 28, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={SP.defaultSpatial}
              style={{ display: "flex", flexDirection: "column", flexGrow: 1, minHeight: 0, minWidth: 0 }}
            >
              <Outlet />
            </motion.div>
          )}
        </CSSTransition>
      </SwitchTransition>
    </Box>
  );
};

export default AppMain;
