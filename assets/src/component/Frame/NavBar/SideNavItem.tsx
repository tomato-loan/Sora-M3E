import { Box, ButtonBase, styled } from "@mui/material";
import { springTransition } from "../../../m3/motion.ts";
import * as React from "react";
import { motion } from "motion/react";
import { SP } from "../../../m3/ui/springs.ts";
import { NoWrapTypography } from "../../Common/StyledComponents.tsx";

const StyledButtonBase = styled(ButtonBase)<{
  active?: boolean;
}>(({ theme, active }) => ({
  borderRadius: "90px",
  display: "flex",
  justifyContent: "left",
  alignItems: "initial",
  width: "100%",
  // M3 navigation active indicator: a secondary container pill that slides between
  // destinations on a spring (rendered by SideNavItemBase).
  position: "relative",
  isolation: "isolate",
  backgroundColor: "transparent",
  color: active ? theme.m3.onSecondaryContainer : undefined,
  fontWeight: active ? 700 : undefined,
  "& .MuiTypography-root": { fontWeight: active ? 700 : undefined },
  transition: springTransition(["background-color", "color", "transform"], "fastEffects"),
  "&:active": { transform: "scale(0.97)" },
}));

export interface SideNavItemBaseProps {
  active?: boolean;
  [key: string]: any;
}
export const SideNavItemBase = React.forwardRef(
  ({ active, ...rest }: SideNavItemBaseProps, ref: React.Ref<HTMLElement>) => {
    const { children, ...others } = rest;
    return (
      <StyledButtonBase active={active} {...others} ref={ref}>
        {active && (
          <motion.span
            layoutId="m3-side-pill"
            transition={SP.bouncy}
            style={{ position: "absolute", inset: 0, borderRadius: 999, background: "var(--m3-secondary-container)", zIndex: -1 }}
          />
        )}
        {children}
      </StyledButtonBase>
    );
  },
);

const StyledSideNavItem = styled(SideNavItemBase)<{ level?: number }>(({ theme, level }) => ({
  "&:hover": {
    backgroundColor: theme.palette.action.hover,
  },
  padding: "4px",
  paddingLeft: `${28 + (level ?? 0) * 16}px`,
  height: "40px",
  display: "flex",
  alignItems: "center",
}));

export interface SideNavItemProps extends SideNavItemBaseProps {
  icon?: React.ReactNode;
  label?: string | React.ReactNode;
  level?: number;
  [key: string]: any;
}

const SideNavItem = React.forwardRef(
  ({ icon, label, level, sx, ...rest }: SideNavItemProps, ref: React.Ref<HTMLElement>) => {
    return (
      <StyledSideNavItem
        level={level}
        sx={{
          ...sx,
        }}
        {...rest}
        ref={ref}
      >
        <Box
          sx={{
            width: 20,
            mr: "14px",
          }}
        >
          {icon}
        </Box>
        <NoWrapTypography variant={"body2"}>{label}</NoWrapTypography>
      </StyledSideNavItem>
    );
  },
);

export default SideNavItem;
