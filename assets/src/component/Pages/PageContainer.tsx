import { BoxProps, useMediaQuery, useTheme } from "@mui/material";
import { RadiusFrame } from "../Frame/RadiusFrame.tsx";

const PageContainer = (props: BoxProps) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  return (
    <RadiusFrame
      {...props}
      sx={{
        flexGrow: 1,
        mb: isMobile ? 0 : 1,
        py: isMobile ? 1 : 3,
        overflow: isMobile ? "visible" : "auto",
        minHeight: 0,
        overscrollBehaviorY: "contain",
        WebkitOverflowScrolling: "touch",
      }}
      square={isMobile}
      withBorder={!isMobile}
    />
  );
};

export default PageContainer;
