import { Box, styled } from "@mui/material";

export const RadiusFrame = styled(Box)<{
  withBorder?: boolean;
  square?: boolean;
}>(({ theme, withBorder, square }) => ({
  // M3: panes separate from the frame by tone, not by an outline. The 1px border stays
  // (transparent) so layouts keep their exact size.
  borderRadius: square ? 0 : 28,
  backgroundColor: theme.palette.background.paper,
  border: withBorder ? "1px solid transparent" : "initial",
}));
