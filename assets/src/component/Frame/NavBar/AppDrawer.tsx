import { Box, Drawer, Popover, PopoverProps, Stack, useMediaQuery, useTheme } from "@mui/material";
import { useContext, useRef } from "react";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import SessionManager from "../../../session";
import TreeNavigation from "../../FileManager/TreeView/TreeNavigation.tsx";
import { PageVariant, PageVariantContext } from "../NavBarFrame.tsx";
import DrawerHeader from "./DrawerHeader.tsx";
import PageNavigation, { AdminPageNavigation } from "./PageNavigation.tsx";
import StorageSummary from "./StorageSummary.tsx";
import CheckinCard from "../../Sora/CheckinCard.tsx";
import RailFab from "../../../m3/shell/RailFab.tsx";
import { SpringGrowTransition } from "../../../m3/SpringTransition.tsx";

export const DrawerContent = ({ sheet }: { sheet?: boolean }) => {
  const { sidebar_bottom } = useAppSelector((state) => state.siteConfig.basic?.config?.custom_html ?? {});
  const scrollRef = useRef<any>();
  const user = SessionManager.currentLoginOrNull();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const pageVariant = useContext(PageVariantContext);
  const isDashboard = pageVariant === PageVariant.dashboard;
  return (
    <>
      {!sheet && <DrawerHeader />}
      {!sheet && !isMobile && !isDashboard && user && <RailFab />}
      <Stack
        direction={"column"}
        spacing={2}
        ref={scrollRef}
        sx={{
          px: 1,
          pb: 1,
          flexGrow: 1,
          mx: 1,
          overflow: sheet ? "visible" : "auto",
          pt: sheet ? 1 : 0,
        }}
      >
        {!isDashboard && (
          <>
            <TreeNavigation scrollRef={scrollRef} hideWithDrawer={!isMobile && !sheet} />
            <PageNavigation />
            {user && (
              <Box>
                <CheckinCard />
                <StorageSummary />
              </Box>
            )}
          </>
        )}
        {isDashboard && <AdminPageNavigation />}
        {sidebar_bottom && (
          <Box sx={{ width: "100%" }}>
            <div dangerouslySetInnerHTML={{ __html: sidebar_bottom }} />
          </Box>
        )}
      </Stack>
    </>
  );
};

export const DrawerPopover = (props: PopoverProps) => {
  const theme = useTheme();
  // Original Cloudreve mobile navigation: the drawer opens as a panel from the menu button.
  return (
    <Popover
      {...props}
      className="m3-no-sheet"
      TransitionComponent={SpringGrowTransition}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      transformOrigin={{ vertical: "top", horizontal: "left" }}
      slotProps={{
        paper: {
          sx: {
            borderRadius: "28px",
            backgroundColor: theme.m3.surfaceContainerLow,
            backgroundImage: "none",
            maxHeight: "calc(100dvh - 96px)",
            overscrollBehavior: "contain",
          },
        },
      }}
    >
      <Box sx={{ width: "70vw", minWidth: 260, maxWidth: 340, display: "flex", flexDirection: "column", pb: 1 }}>
        <DrawerContent />
      </Box>
    </Popover>
  );
};

const AppDrawer = () => {
  const theme = useTheme();
  const open = useAppSelector((state) => state.globalState.drawerOpen);
  const drawerWidth = useAppSelector((state) => state.globalState.drawerWidth);
  const appBarBg = theme.m3.frame;

  return (
    <Drawer
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        display: "flex",
        "& .MuiDrawer-paper": {
          width: drawerWidth,
          boxSizing: "border-box",
          backgroundColor: appBarBg,
          borderRight: "initial",
        },
      }}
      variant="persistent"
      anchor="left"
      open={open}
    >
      <DrawerContent />
    </Drawer>
  );
};

export default AppDrawer;
